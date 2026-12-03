// --- SHARED UTILITY FUNCTIONS ---
// Pure functions extracted from app.js for testability.
// Loaded as a <script> tag in the browser (defines globals) and as a
// CommonJS module in Node (for Jest tests).

// ============================================================
// TIME & DATE FORMATTING
// ============================================================

/**
 * Convert a float hour value to a display string.
 * Examples: 10.0 → "10:00am", 10.5 → "10:30am", 13.25 → "1:15pm"
 */
function formatTime(val) {
    const h = Math.floor(val);
    const frac = val % 1;
    let m;
    if (frac === 0) m = '00';
    else if (frac === 0.25) m = '15';
    else if (frac === 0.5) m = '30';
    else if (frac === 0.75) m = '45';
    else m = String(Math.round(frac * 60)).padStart(2, '0');
    const suffix = h >= 12 ? 'pm' : 'am';
    const h12 = h % 12 || 12;
    return `${h12}:${m}${suffix}`;
}

/**
 * Format a Date as "YYYY-MM-DD" for ISO string comparisons.
 */
function formatDateISO(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Format a Date as a short "M/D" display string.
 */
function formatDateShort(d) {
    return (d.getMonth() + 1) + "/" + d.getDate();
}

/**
 * Get the week key for a date (the Sunday that starts the week).
 * Returns a string like "YYYY-MM-DD" with zero-padded month/day.
 */
function getWeekKey(d) {
    const d2 = new Date(d);
    const day = d2.getDay();
    const diff = d2.getDate() - day;
    const s = new Date(d2.setDate(diff));
    return `${s.getFullYear()}-${String(s.getMonth() + 1).padStart(2, '0')}-${String(s.getDate()).padStart(2, '0')}`;
}

/**
 * Get the Date object for the Sunday that starts the week containing `date`.
 */
function getWeekStart(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day;
    return new Date(d.setDate(diff));
}

// ============================================================
// STRING UTILITIES
// ============================================================

/**
 * Escape HTML special characters to prevent XSS.
 */
function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

// ============================================================
// SLOT ID UTILITIES
// ============================================================

/**
 * Normalize a sub-room index value from a slot ID part.
 * Handles null, undefined, empty string, and the strings "null"/"undefined".
 * Returns null or a parsed integer.
 */
function normalizeSubIndex(val) {
    if (val === null || val === undefined || val === '' || val === 'null' || val === 'undefined') {
        return null;
    }
    return parseInt(val);
}

/**
 * Parse a slot ID into its component parts.
 * Slot ID format: "{resId}_{weekKey}_{dayIndex}_{startTime}[_{subRoomIndex}]"
 *
 * @param {string} slotId - The full slot ID string
 * @param {string} resId  - The resource ID prefix to strip
 * @returns {{ weekKey: string, dayIndex: number, startTime: number, subRoomIndex: number|null }}
 */
function parseSlotId(slotId, resId) {
    const prefix = resId + "_";
    const suffix = slotId.substring(prefix.length);
    const parts = suffix.split('_');
    return {
        weekKey: parts[0],
        dayIndex: parseInt(parts[1]),
        startTime: parseFloat(parts[2]),
        subRoomIndex: normalizeSubIndex(parts[3])
    };
}

/**
 * Build a slot ID string from component parts.
 */
function buildSlotId(resId, weekKey, dayIndex, startTime, subRoomIndex) {
    let id = `${resId}_${weekKey}_${dayIndex}_${startTime}`;
    if (subRoomIndex !== null && subRoomIndex !== undefined) {
        id += `_${subRoomIndex}`;
    }
    return id;
}

// ============================================================
// CLOSURE DATE HELPERS
// ============================================================

/**
 * Check if a date is a closure date for the given resource.
 * Returns the closure reason string if closed, or null if open.
 *
 * @param {object} res  - Resource object with closuresByYear (and optionally legacy closureDates)
 * @param {Date}   date - The date to check
 * @returns {string|null}
 */
function getClosureReason(res, date) {
    const dateStr = formatDateISO(date);
    const year = String(date.getFullYear());

    // Check closuresByYear (new format)
    if (res.closuresByYear) {
        // Check the date's year and prior year (for ranges spanning year boundaries)
        const yearsToCheck = [String(parseInt(year) - 1), year];
        for (const y of yearsToCheck) {
            const closures = res.closuresByYear[y];
            if (!closures || !Array.isArray(closures)) continue;
            for (const closure of closures) {
                if (!closure.endDate) {
                    if (closure.date === dateStr) return closure.reason;
                } else {
                    if (dateStr >= closure.date && dateStr <= closure.endDate) return closure.reason;
                }
            }
        }
    }

    // Fallback: check legacy closureDates array (pre-migration)
    if (res.closureDates && Array.isArray(res.closureDates)) {
        for (const closure of res.closureDates) {
            if (!closure.endDate) {
                if (closure.date === dateStr) return closure.reason;
            } else {
                if (dateStr >= closure.date && dateStr <= closure.endDate) return closure.reason;
            }
        }
    }

    return null;
}

/**
 * Migrate legacy closureDates array to closuresByYear format.
 * Mutates the resource object. Returns true if migration occurred.
 */
function migrateClosureDates(res) {
    if (res.closureDates && Array.isArray(res.closureDates) && res.closureDates.length > 0) {
        if (!res.closuresByYear) res.closuresByYear = {};
        res.closureDates.forEach(c => {
            const year = c.date.substring(0, 4);
            if (!res.closuresByYear[year]) res.closuresByYear[year] = [];
            // Avoid duplicates
            if (!res.closuresByYear[year].some(existing => existing.date === c.date && existing.endDate === c.endDate)) {
                res.closuresByYear[year].push({ ...c });
            }
        });
        delete res.closureDates;
        return true;
    }
    if (!res.closuresByYear) res.closuresByYear = {};
    return false;
}

/**
 * Get all closures for a specific year from a resource.
 */
function getClosuresForYear(res, year) {
    if (!res.closuresByYear) return [];
    return res.closuresByYear[String(year)] || [];
}

/**
 * Get all closures across all years (flat list).
 */
function getAllClosures(res) {
    if (!res.closuresByYear) return [];
    let all = [];
    Object.values(res.closuresByYear).forEach(yearClosures => {
        all = all.concat(yearClosures);
    });
    return all;
}

// ============================================================
// SUB-ROOM HELPERS
// ============================================================

/**
 * Migrate legacy comma-separated subRooms string to array of objects.
 * Mutates the resource object. Returns true if migration occurred.
 *
 * Note: Uses Date.now() for ID generation, so output IDs are non-deterministic.
 */
function migrateSubRooms(res) {
    if (typeof res.subRooms === 'string' && res.subRooms.trim()) {
        const names = res.subRooms.split(',').map(s => s.trim()).filter(s => s);
        res.subRooms = names.map((name, idx) => ({
            id: 'sr-' + Date.now().toString(36) + idx,
            name: name,
            active: true,
            displayOrder: idx
        }));
        return true;
    }
    if (!res.subRooms || res.subRooms === '') {
        res.subRooms = [];
    }
    return false;
}

/**
 * Get active sub-rooms sorted by displayOrder.
 * Returns array with _arrayIndex added to each sub-room.
 */
function getActiveSubRooms(res) {
    if (!Array.isArray(res.subRooms) || res.subRooms.length === 0) return [];
    return res.subRooms
        .map((sr, idx) => ({ ...sr, _arrayIndex: idx }))
        .filter(sr => sr.active !== false)
        .sort((a, b) => (a.displayOrder ?? a._arrayIndex) - (b.displayOrder ?? b._arrayIndex));
}

/**
 * Get sub-room name by array index. Falls back to "Room N" if not found.
 */
function getSubRoomName(res, arrayIndex) {
    if (!Array.isArray(res.subRooms)) return 'Room ' + (arrayIndex + 1);
    const sr = res.subRooms[arrayIndex];
    return sr ? sr.name : 'Room ' + (arrayIndex + 1);
}

// ============================================================
// RECURRING BOOKING DATE HELPERS
// ============================================================

/**
 * Get the Nth occurrence of a weekday in a month (1-indexed N).
 * Returns null if that occurrence doesn't exist (e.g., 5th Wednesday).
 *
 * @param {number} year    - Full year (e.g. 2025)
 * @param {number} month   - 0-indexed month (0=January)
 * @param {number} weekday - Day of week (0=Sunday, 6=Saturday)
 * @param {number} n       - Which occurrence (1=first, 2=second, etc.)
 * @returns {Date|null}
 */
function getNthWeekdayOfMonth(year, month, weekday, n) {
    const first = new Date(year, month, 1);
    let dayOffset = weekday - first.getDay();
    if (dayOffset < 0) dayOffset += 7;
    const firstOccurrence = 1 + dayOffset;
    const target = firstOccurrence + (n - 1) * 7;
    const result = new Date(year, month, target);
    if (result.getMonth() !== month) return null;
    return result;
}

/**
 * Get the last occurrence of a weekday in a month.
 *
 * @param {number} year    - Full year (e.g. 2025)
 * @param {number} month   - 0-indexed month (0=January)
 * @param {number} weekday - Day of week (0=Sunday, 6=Saturday)
 * @returns {Date}
 */
function getLastWeekdayOfMonth(year, month, weekday) {
    const lastDay = new Date(year, month + 1, 0);
    let dayOffset = lastDay.getDay() - weekday;
    if (dayOffset < 0) dayOffset += 7;
    return new Date(year, month, lastDay.getDate() - dayOffset);
}

// ============================================================
// BOOKING ANONYMIZATION
// ============================================================

/**
 * Determine if a booking should be locked (read-only).
 * Locks any booking on a date before today, regardless of view mode.
 *
 * @param {string} weekKey  - Week key string "YYYY-M-D"
 * @param {number} dayIndex - Day index 0-6
 * @param {object} res      - Resource object (accepted for API compatibility)
 * @param {Date}   [today]  - Override "today" for testing (defaults to new Date())
 * @returns {boolean}
 */
function isBookingLocked(weekKey, dayIndex, res, today) {
    const [y, m, d] = weekKey.split('-').map(Number);
    const bookingDate = new Date(y, m - 1, d);
    bookingDate.setDate(bookingDate.getDate() + dayIndex);
    bookingDate.setHours(0, 0, 0, 0);

    if (!today) today = new Date();
    today = new Date(today);
    today.setHours(0, 0, 0, 0);

    return bookingDate < today;
}

/**
 * Determine if a booking should be anonymized (past data privacy).
 * Checks the anonymityBufferMonths setting.
 *
 * @param {string} weekKey  - Week key string "YYYY-M-D"
 * @param {number} dayIndex - Day index 0-6
 * @param {object} res      - Resource object (needs viewMode and anonymityBufferMonths)
 * @param {Date}   [today]  - Override "today" for testing (defaults to new Date())
 * @returns {boolean}
 */
function isBookingAnonymized(weekKey, dayIndex, res, today) {
    const buffer = parseInt(res.anonymityBufferMonths || 0, 10);
    if (buffer === 0) {
        return isBookingLocked(weekKey, dayIndex, res, today);
    }

    const [y, m, d] = weekKey.split('-').map(Number);
    const bookingDate = new Date(y, m - 1, d);
    bookingDate.setDate(bookingDate.getDate() + dayIndex);
    bookingDate.setHours(0, 0, 0, 0);

    if (!today) today = new Date();
    today = new Date(today);
    today.setHours(0, 0, 0, 0);

    const cutoffDate = new Date(today.getFullYear(), today.getMonth() - buffer, 1);
    return bookingDate < cutoffDate;
}

// ============================================================
// CONFLICT DETECTION
// ============================================================

/**
 * Check if a proposed booking time conflicts with existing bookings.
 * Pure function - takes all needed data as arguments.
 *
 * @param {number} startTime   - Proposed start time (float hours)
 * @param {number} duration    - Proposed duration (float hours)
 * @param {number} dayIndex    - Day index (0-6)
 * @param {number|null} subRoomIndex - Sub-room index or null
 * @param {object} allBookings - Map of slotId → booking data
 * @param {string} resId       - Resource ID
 * @param {string} weekKey     - Week key string
 * @param {string} [excludeSlotId] - Slot ID to exclude (for editing existing bookings)
 * @returns {{ hasConflict: boolean, conflictingId?: string }}
 */
function checkTimeConflict(startTime, duration, dayIndex, subRoomIndex, allBookings, resId, weekKey, excludeSlotId) {
    const proposedEnd = startTime + duration;
    const prefix = resId + "_" + weekKey;

    for (const [slotId, booking] of Object.entries(allBookings)) {
        if (!slotId.startsWith(prefix)) continue;
        if (excludeSlotId && slotId === excludeSlotId) continue;

        const parsed = parseSlotId(slotId, resId);
        if (parsed.dayIndex !== dayIndex) continue;
        if (normalizeSubIndex(parsed.subRoomIndex) !== normalizeSubIndex(subRoomIndex)) continue;

        const existingStart = parsed.startTime;
        const existingEnd = existingStart + booking.duration;

        if (startTime < existingEnd && proposedEnd > existingStart) {
            return { hasConflict: true, conflictingId: slotId };
        }
    }

    return { hasConflict: false };
}

// ============================================================
// CURRENT TIME HELPER
// ============================================================

/**
 * Get the current time as a float hour value.
 * Example: 2:30 PM → 14.5, 9:15 AM → 9.25
 *
 * @param {Date} [now] - Override "now" for testing (defaults to new Date())
 * @returns {number}
 */
function getCurrentTimeFloat(now) {
    if (!now) now = new Date();
    return now.getHours() + now.getMinutes() / 60;
}

// ============================================================
// GRID START HOUR
// ============================================================

/**
 * The hour the schedule grid's first row starts at: the earliest opening hour
 * among the days that are open. A day whose start equals its end is closed
 * (the admin "Closed" checkbox saves it as 0-0), so it must not count, or a
 * closed Sunday would make the grid appear to start at midnight. Falls back to
 * 9 when every day is closed, matching renderGrid().
 *
 * @param {number[]} hours - [Sun_start, Sun_end, Mon_start, Mon_end, ...]
 * @returns {number}
 */
function getGridStartHour(hours) {
    let minH = 24, maxH = 0;
    for (let i = 0; i < 14; i += 2) {
        if (hours[i] !== hours[i + 1]) {
            if (hours[i] < minH) minH = hours[i];
            if (hours[i + 1] > maxH) maxH = hours[i + 1];
        }
    }
    return minH > maxH ? 9 : minH;
}

// ============================================================
// COSMETIC CLOSING TIME
// ============================================================

/**
 * Apply the cosmetic closing time offset for display purposes.
 * If a time value equals the day's closing hour and cosmeticCloseMinutes > 0,
 * the displayed time is shifted earlier by that many minutes.
 * Non-closing times are returned unchanged.
 *
 * Example: formatCosmeticTime(18, 18, 10) → formatTime(17.833...) → "5:50pm"
 *          formatCosmeticTime(10.5, 18, 10) → formatTime(10.5) → "10:30am"
 *
 * @param {number} timeVal             - The time value (float hours)
 * @param {number} dayEnd              - The day's actual closing hour (float)
 * @param {number} cosmeticCloseMinutes - Minutes to subtract from closing time display (0 = disabled)
 * @returns {string} Formatted time string
 */
function formatCosmeticTime(timeVal, dayEnd, cosmeticCloseMinutes) {
    if (cosmeticCloseMinutes > 0 && timeVal === dayEnd) {
        return formatTime(dayEnd - (cosmeticCloseMinutes / 60));
    }
    return formatTime(timeVal);
}

// ============================================================
// STAFF NAME NORMALIZATION
// ============================================================

/**
 * Normalize a staff name for consistent stats grouping.
 * Trims whitespace, collapses internal runs of whitespace,
 * and title-cases each word.
 *
 * @param {string} name - Raw staff name input
 * @returns {string} Normalized name, or "Unknown" if empty/falsy
 */
function normalizeStaffName(name) {
    if (!name || typeof name !== 'string') return 'Unknown';
    const trimmed = name.trim().replace(/\s+/g, ' ');
    if (trimmed === '') return 'Unknown';
    return trimmed.replace(/\S+/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
}

// ============================================================
// RESOURCE LIST PERSISTENCE SAFEGUARDS
// ============================================================

/**
 * Classify a resource-list snapshot to decide how the app should react.
 *
 * The whole resource list lives in a single Firestore document, and every write
 * fully overwrites it. To stop a transiently missing/empty document from
 * silently wiping real configuration, the realtime listener routes snapshots
 * through this classifier:
 *
 *   - 'load'      → a non-empty list is present; load it normally.
 *   - 'fault'     → the list is empty/missing BUT real resources already loaded
 *                   this session, so this is almost certainly a fault (deleted
 *                   doc, permission blip, malformed data). Do NOT overwrite —
 *                   keep what we have and warn.
 *   - 'first-run' → empty/missing and nothing has ever loaded: a genuinely empty
 *                   database. Safe to start fresh.
 *
 * @param {*} list - The `list` field from the snapshot (any type).
 * @param {boolean} everLoaded - Whether a non-empty list has loaded before.
 * @returns {'load'|'fault'|'first-run'}
 */
function classifyResourceSnapshot(list, everLoaded) {
    if (Array.isArray(list) && list.length > 0) return 'load';
    return everLoaded ? 'fault' : 'first-run';
}

/**
 * Guard for persisting the resource list. Returns false when a write would be
 * destructive — an empty list while real resources have already loaded — unless
 * explicitly allowed (e.g. an intentional reset).
 *
 * @param {*} list - The list about to be written.
 * @param {boolean} everLoaded - Whether a non-empty list has loaded before.
 * @param {boolean} [allowEmpty=false] - Permit an intentional empty write.
 * @returns {boolean} True if the write is safe to perform.
 */
function shouldPersistResourceList(list, everLoaded, allowEmpty = false) {
    if (!Array.isArray(list)) return false;
    if (list.length === 0 && everLoaded && !allowEmpty) return false;
    return true;
}

// ============================================================
// FUTURE-DATE & PRESENCE HELPERS
// ============================================================

/**
 * Whole calendar days between today and the date a slot falls on.
 * 0 = today, 1 = tomorrow, negative = past. Compares local calendar dates
 * (not elapsed hours), so it is safe across daylight-saving changes.
 *
 * @param {string} weekKey   - "YYYY-MM-DD" Sunday that starts the slot's week
 * @param {number} dayIndex  - 0-6 (Sunday = 0)
 * @param {Date} [now]       - Override "now" for testing
 * @returns {number}
 */
function getDaysFromToday(weekKey, dayIndex, now) {
    const [y, m, d] = weekKey.split('-').map(Number);
    const target = new Date(y, m - 1, d + parseInt(dayIndex));
    const ref = now ? new Date(now) : new Date();
    const today = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
    return Math.round((target - today) / 86400000);
}

/**
 * Is a "someone is booking this" hold still live? A hold counts as fresh when
 * its last heartbeat is within ttlMs of now. Holds with no timestamp yet
 * (a write still in flight) are treated as stale.
 *
 * @param {number|null} updatedAtMs - Last heartbeat, epoch ms
 * @param {number} nowMs            - Current time, epoch ms
 * @param {number} ttlMs            - Max age before the hold is ignored
 * @returns {boolean}
 */
function isPresenceHoldFresh(updatedAtMs, nowMs, ttlMs) {
    if (typeof updatedAtMs !== 'number' || isNaN(updatedAtMs)) return false;
    return (nowMs - updatedAtMs) <= ttlMs;
}

// ============================================================
// STATS DISPLAY HELPERS
// ============================================================

/** Stats grid: a day at or above this % of its open hours counts as full. */
const STATS_FULL_DAY_PCT = 75;
/**
 * Stats grid: a finished day counts as quiet when it is less than this share of
 * the room's typical (median) day. Relative, not a fixed %, because a fixed line
 * painted half the year amber on rooms that normally run near it.
 */
const STATS_QUIET_DAY_FRACTION = 0.5;

/**
 * Format hours with quarter-hour fractions: 5.75 -> "5¾", 0.5 -> "½", 3 -> "3".
 * Values that are not whole quarters fall back to at most two decimals.
 *
 * @param {number} hours
 * @returns {string}
 */
function formatHoursFraction(hours) {
    if (typeof hours !== 'number' || !isFinite(hours)) return '';
    const quarters = Math.round(hours * 4);
    if (Math.abs(quarters - hours * 4) > 1e-6) return String(parseFloat(hours.toFixed(2)));
    const whole = Math.floor(quarters / 4);
    const frac = ['', '\u00BC', '\u00BD', '\u00BE'][quarters % 4];
    if (whole === 0) return frac || '0';
    return whole + frac;
}

/**
 * The quiet line for the stats grid: half the median fill % of the room's
 * finished open days, rounded to a whole percent so the legend can state it
 * exactly. A room whose typical day is empty gets 0, which marks nothing quiet:
 * an empty day is not unusual there.
 *
 * @param {number[]} dayPcts - Fill % (0-100) of each finished open day.
 * @returns {{ medianPct: number, cutoffPct: number }}
 */
function getQuietDayCutoff(dayPcts) {
    const vals = (Array.isArray(dayPcts) ? dayPcts : [])
        .filter(v => typeof v === 'number' && isFinite(v))
        .sort((a, b) => a - b);
    if (vals.length === 0) return { medianPct: 0, cutoffPct: 0 };
    const mid = Math.floor(vals.length / 2);
    const medianPct = vals.length % 2 ? vals[mid] : (vals[mid - 1] + vals[mid]) / 2;
    return { medianPct, cutoffPct: Math.round(medianPct * STATS_QUIET_DAY_FRACTION) };
}

/**
 * Classify a day for the stats grid by how full it was: 'full' at or above
 * STATS_FULL_DAY_PCT of its open hours, 'quiet' below quietCutoffPct (from
 * getQuietDayCutoff), otherwise 'normal'. A day that isn't over yet (today or
 * later) is never 'quiet', since more bookings may still land on it. With no
 * cutoff (0 or missing) nothing is quiet.
 *
 * @param {number} hours - Hours booked that day.
 * @param {number} availableHours - Open hours that day (times rooms, for multi-room resources).
 * @param {boolean} dayIsOver - True for days before today.
 * @param {number} [quietCutoffPct] - Fill % below which a finished day is quiet.
 * @returns {'full'|'quiet'|'normal'}
 */
function classifyDayFullness(hours, availableHours, dayIsOver, quietCutoffPct) {
    if (!(availableHours > 0)) return 'normal';
    const pct = (hours / availableHours) * 100;
    if (pct >= STATS_FULL_DAY_PCT) return 'full';
    if (dayIsOver && quietCutoffPct > 0 && pct < quietCutoffPct) return 'quiet';
    return 'normal';
}

/**
 * Lay a month out as a Sunday-first wall calendar: 42 cells (6 weeks x 7
 * days), each the day of the month or 0 for a blank before the 1st or after
 * the last day. Always 6 weeks, so month cards in a row line up.
 *
 * @param {number} year
 * @param {number} month - 0-11.
 * @returns {number[]}
 */
function monthCalendarCells(year, month) {
    const lead = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < 42; i++) {
        const day = i - lead + 1;
        cells.push(day >= 1 && day <= daysInMonth ? day : 0);
    }
    return cells;
}

// ============================================================
// ALT+N "JUMP TO NOW" WINDOW
// ============================================================

/** How far ahead the Alt+N highlight reaches, in hours. */
const NOW_FLASH_WINDOW_HOURS = 1;

/**
 * The span the Alt+N highlight covers: from the start of the booking slot that
 * contains `now` (15 or 30 minutes, the resource's grain) to one hour after
 * that, clipped to opening hours. Forward-looking on purpose: after pressing
 * Alt+N the question is usually "is it free now, and for how long?".
 *
 * @param {number} now - Current time as float hours (e.g. 14.833 for 2:50pm).
 * @param {number} minH - Grid start (float hours).
 * @param {number} maxH - Grid end (float hours).
 * @param {boolean} useQuarterHour - True for 15-minute slots, else 30.
 * @returns {{start: number, end: number} | null} null when `now` is outside [minH, maxH).
 */
function getNowFlashWindow(now, minH, maxH, useQuarterHour) {
    if (!(now >= minH && now < maxH)) return null;
    const grain = useQuarterHour ? 0.25 : 0.5;
    const slotStart = Math.floor(now / grain + 1e-9) * grain;
    const start = Math.max(minH, slotStart);
    const end = Math.min(maxH, slotStart + NOW_FLASH_WINDOW_HOURS);
    return { start, end };
}

// ============================================================
// SAME-DAY NAME CHECK
// ============================================================

// Words ignored when comparing names word by word, so two event names don't
// look alike just because both contain "of" or "the".
const NAME_FILLER_WORDS = ['a', 'an', 'and', 'the', 'of', 'for', 'with', 'to', 'at', 'in', 'on'];

/**
 * Split a typed name into comparable words: lowercase, accents removed,
 * apostrophes dropped ("O'Brien" -> "obrien"), anything else that isn't a
 * letter or digit treated as a separator. Works for non-Latin scripts too.
 */
function nameWords(name) {
    if (!name || typeof name !== 'string') return [];
    return name
        .normalize('NFD').replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/['‘’`]/g, '')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
        .split(' ')
        .filter(Boolean);
}

// Edit distance between two short words (insert, delete, substitute).
function wordEditDistance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const cur = [i];
        for (let j = 1; j <= b.length; j++) {
            cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        prev = cur;
    }
    return prev[b.length];
}

function wordsMatch(a, b, loose) {
    if (a === b) return true;
    if (!loose) return false;
    const shorter = Math.min(a.length, b.length);
    const dist = wordEditDistance(a, b);
    return (shorter >= 3 && dist <= 1) || (shorter >= 7 && dist <= 2);
}

/**
 * Do two booking names probably refer to the same patron or event?
 *
 *   strict   - same words in the same order, ignoring case, accents, punctuation
 *   standard - strict, or two words in common in any order ("Lopez, Maria"),
 *              or one word in common when that is the whole of the shorter name
 *              ("Lopez" / "Maria Lopez"), or one word in common plus an initial
 *              that agrees ("Maria L" / "Maria Lopez" / "Maria L (tutoring)")
 *   loose    - standard, but words also match with a small typo ("Jon" / "John")
 *
 * Unknown sensitivities are treated as 'standard'.
 */
function namesLookAlike(a, b, sensitivity) {
    const wa = nameWords(a);
    const wb = nameWords(b);
    if (!wa.length || !wb.length) return false;
    if (wa.join(' ') === wb.join(' ')) return true;
    if (sensitivity === 'strict') return false;
    const loose = sensitivity === 'loose';

    // Drop filler words, unless that would leave nothing to compare.
    const dropFiller = words => {
        const kept = words.filter(w => !NAME_FILLER_WORDS.includes(w));
        return kept.length ? kept : words;
    };
    const fa = dropFiller(wa);
    const fb = dropFiller(wb);

    // Pair up whole words (2+ letters); each word in the other name pairs once.
    const used = fb.map(() => false);
    const restA = [];
    let shared = 0;
    fa.forEach(w => {
        const j = w.length < 2 ? -1 : fb.findIndex((v, k) => !used[k] && v.length >= 2 && wordsMatch(w, v, loose));
        if (j >= 0) { used[j] = true; shared++; }
        else restA.push(w);
    });
    if (shared === 0) return false;
    if (shared >= 2) return true;
    if (Math.min(fa.length, fb.length) === 1) return true;

    const restB = fb.filter((v, k) => !used[k]);
    // A lone initial agrees with a word starting with that letter, or with the
    // same lone initial ("Maria L" / "Maria L (tutoring)" / "L. Maria").
    const initialAgrees = (initials, words) =>
        initials.some(i => i.length === 1 && words.some(w => w[0] === i));
    return initialAgrees(restA, restB) || initialAgrees(restB, restA);
}

/**
 * Bookings on the same resource and day whose name looks like `name`.
 * `bookings` is a map of slot ID -> booking data (the shape of `allBookings`).
 * Every sub-room of the day counts. Skips `excludeId` (the slot being booked)
 * and bookings the janitor has already scrubbed. Sorted by start time.
 *
 * Returns [{ id, name, start, duration, subIndex }].
 */
function findSameDayNameMatches(name, bookings, opts) {
    const { resId, weekKey, dayIndex, excludeId, sensitivity } = opts || {};
    if (!bookings || !nameWords(name).length) return [];
    const prefix = `${resId}_${weekKey}_${dayIndex}_`;
    const matches = [];
    Object.keys(bookings).forEach(id => {
        if (id === excludeId || !id.startsWith(prefix)) return;
        const b = bookings[id];
        if (!b || b.isScrubbed || !namesLookAlike(name, b.name, sensitivity)) return;
        const p = parseSlotId(id, resId);
        matches.push({
            id,
            name: b.name,
            start: p.startTime,
            duration: parseFloat(b.duration) || 0,
            subIndex: p.subRoomIndex
        });
    });
    const subOrder = s => (s === null || s === undefined ? -1 : s);
    matches.sort((x, y) => x.start - y.start || subOrder(x.subIndex) - subOrder(y.subIndex));
    return matches;
}

// ============================================================
// MODULE EXPORT (Node.js / Jest) — no-op in the browser
// ============================================================

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        formatTime,
        formatDateISO,
        formatDateShort,
        getWeekKey,
        getWeekStart,
        escapeHtml,
        normalizeSubIndex,
        parseSlotId,
        buildSlotId,
        getClosureReason,
        migrateClosureDates,
        getClosuresForYear,
        getAllClosures,
        migrateSubRooms,
        getActiveSubRooms,
        getSubRoomName,
        getNthWeekdayOfMonth,
        getLastWeekdayOfMonth,
        isBookingLocked,
        isBookingAnonymized,
        checkTimeConflict,
        formatCosmeticTime,
        getCurrentTimeFloat,
        normalizeStaffName,
        classifyResourceSnapshot,
        shouldPersistResourceList,
        getDaysFromToday,
        isPresenceHoldFresh,
        STATS_FULL_DAY_PCT,
        STATS_QUIET_DAY_FRACTION,
        formatHoursFraction,
        getQuietDayCutoff,
        classifyDayFullness,
        monthCalendarCells,
        NOW_FLASH_WINDOW_HOURS,
        getNowFlashWindow,
        getGridStartHour,
        nameWords,
        namesLookAlike,
        findSameDayNameMatches
    };
}
