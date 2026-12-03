const {
    getGridStartHour,
    nameWords,
    namesLookAlike,
    findSameDayNameMatches,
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
    getNowFlashWindow
} = require('./utils');

// ============================================================
// formatTime
// ============================================================

describe('formatTime', () => {
    test('formats whole hours (AM)', () => {
        expect(formatTime(10)).toBe('10:00am');
        expect(formatTime(9)).toBe('9:00am');
        expect(formatTime(0)).toBe('12:00am');
    });

    test('formats whole hours (PM)', () => {
        expect(formatTime(12)).toBe('12:00pm');
        expect(formatTime(13)).toBe('1:00pm');
        expect(formatTime(23)).toBe('11:00pm');
    });

    test('formats half hours', () => {
        expect(formatTime(10.5)).toBe('10:30am');
        expect(formatTime(13.5)).toBe('1:30pm');
    });

    test('formats quarter hours', () => {
        expect(formatTime(10.25)).toBe('10:15am');
        expect(formatTime(10.75)).toBe('10:45am');
        expect(formatTime(14.25)).toBe('2:15pm');
    });

    test('handles noon and midnight', () => {
        expect(formatTime(0)).toBe('12:00am');
        expect(formatTime(12)).toBe('12:00pm');
    });
});

// ============================================================
// formatDateISO
// ============================================================

describe('formatDateISO', () => {
    test('formats date as YYYY-MM-DD with zero padding', () => {
        expect(formatDateISO(new Date(2025, 0, 5))).toBe('2025-01-05');
        expect(formatDateISO(new Date(2025, 11, 25))).toBe('2025-12-25');
    });

    test('handles single-digit months and days', () => {
        expect(formatDateISO(new Date(2025, 2, 3))).toBe('2025-03-03');
    });
});

// ============================================================
// formatDateShort
// ============================================================

describe('formatDateShort', () => {
    test('formats as M/D without zero padding', () => {
        expect(formatDateShort(new Date(2025, 0, 5))).toBe('1/5');
        expect(formatDateShort(new Date(2025, 11, 25))).toBe('12/25');
    });
});

// ============================================================
// getWeekKey
// ============================================================

describe('getWeekKey', () => {
    test('returns Sunday-based week key', () => {
        // Wednesday Jan 8, 2025 → week starts Sunday Jan 5
        expect(getWeekKey(new Date(2025, 0, 8))).toBe('2025-01-05');
    });

    test('Sunday returns itself', () => {
        expect(getWeekKey(new Date(2025, 0, 5))).toBe('2025-01-05');
    });

    test('Saturday returns prior Sunday', () => {
        // Saturday Jan 11, 2025 → Sunday Jan 5
        expect(getWeekKey(new Date(2025, 0, 11))).toBe('2025-01-05');
    });
});

// ============================================================
// getWeekStart
// ============================================================

describe('getWeekStart', () => {
    test('returns Date object for week start Sunday', () => {
        const result = getWeekStart(new Date(2025, 0, 8)); // Wednesday
        expect(result.getDay()).toBe(0); // Sunday
        expect(result.getDate()).toBe(5);
    });

    test('Sunday returns itself', () => {
        const sunday = new Date(2025, 0, 5);
        const result = getWeekStart(sunday);
        expect(result.getDate()).toBe(5);
    });
});

// ============================================================
// escapeHtml
// ============================================================

describe('escapeHtml', () => {
    test('escapes all HTML special characters', () => {
        expect(escapeHtml('<script>"test" & \'alert\'</script>')).toBe(
            '&lt;script&gt;&quot;test&quot; &amp; &#039;alert&#039;&lt;/script&gt;'
        );
    });

    test('returns empty string for falsy input', () => {
        expect(escapeHtml('')).toBe('');
        expect(escapeHtml(null)).toBe('');
        expect(escapeHtml(undefined)).toBe('');
    });

    test('passes through plain text unchanged', () => {
        expect(escapeHtml('Hello World')).toBe('Hello World');
    });
});

// ============================================================
// normalizeSubIndex
// ============================================================

describe('normalizeSubIndex', () => {
    test('returns null for empty/null/undefined values', () => {
        expect(normalizeSubIndex(null)).toBeNull();
        expect(normalizeSubIndex(undefined)).toBeNull();
        expect(normalizeSubIndex('')).toBeNull();
        expect(normalizeSubIndex('null')).toBeNull();
        expect(normalizeSubIndex('undefined')).toBeNull();
    });

    test('parses numeric strings to integers', () => {
        expect(normalizeSubIndex('0')).toBe(0);
        expect(normalizeSubIndex('3')).toBe(3);
        expect(normalizeSubIndex('12')).toBe(12);
    });

    test('handles numeric input', () => {
        expect(normalizeSubIndex(0)).toBe(0);
        expect(normalizeSubIndex(5)).toBe(5);
    });
});

// ============================================================
// parseSlotId / buildSlotId
// ============================================================

describe('parseSlotId', () => {
    test('parses standard slot ID (no sub-room)', () => {
        const result = parseSlotId('res-default_2025-01-05_3_10.5', 'res-default');
        expect(result).toEqual({
            weekKey: '2025-01-05',
            dayIndex: 3,
            startTime: 10.5,
            subRoomIndex: null
        });
    });

    test('parses slot ID with sub-room index', () => {
        const result = parseSlotId('res-default_2025-01-05_3_10.5_2', 'res-default');
        expect(result).toEqual({
            weekKey: '2025-01-05',
            dayIndex: 3,
            startTime: 10.5,
            subRoomIndex: 2
        });
    });

    test('handles resource IDs with hyphens', () => {
        const result = parseSlotId('my-res-id_2025-01-05_0_8', 'my-res-id');
        expect(result.weekKey).toBe('2025-01-05');
        expect(result.dayIndex).toBe(0);
        expect(result.startTime).toBe(8);
    });
});

describe('buildSlotId', () => {
    test('builds slot ID without sub-room', () => {
        expect(buildSlotId('res-default', '2025-01-05', 3, 10.5, null))
            .toBe('res-default_2025-01-05_3_10.5');
    });

    test('builds slot ID with sub-room', () => {
        expect(buildSlotId('res-default', '2025-01-05', 3, 10.5, 2))
            .toBe('res-default_2025-01-05_3_10.5_2');
    });

    test('roundtrips with parseSlotId', () => {
        const original = 'res-default_2025-01-05_3_10.5_2';
        const parsed = parseSlotId(original, 'res-default');
        const rebuilt = buildSlotId('res-default', parsed.weekKey, parsed.dayIndex, parsed.startTime, parsed.subRoomIndex);
        expect(rebuilt).toBe(original);
    });
});

// ============================================================
// getClosureReason
// ============================================================

describe('getClosureReason', () => {
    test('returns reason for a single-day closure', () => {
        const res = {
            closuresByYear: {
                '2025': [{ date: '2025-07-04', reason: 'Independence Day' }]
            }
        };
        expect(getClosureReason(res, new Date(2025, 6, 4))).toBe('Independence Day');
    });

    test('returns null for non-closure date', () => {
        const res = {
            closuresByYear: {
                '2025': [{ date: '2025-07-04', reason: 'Independence Day' }]
            }
        };
        expect(getClosureReason(res, new Date(2025, 6, 5))).toBeNull();
    });

    test('handles date ranges', () => {
        const res = {
            closuresByYear: {
                '2025': [{ date: '2025-12-24', endDate: '2025-12-26', reason: 'Holiday Break' }]
            }
        };
        expect(getClosureReason(res, new Date(2025, 11, 24))).toBe('Holiday Break');
        expect(getClosureReason(res, new Date(2025, 11, 25))).toBe('Holiday Break');
        expect(getClosureReason(res, new Date(2025, 11, 26))).toBe('Holiday Break');
        expect(getClosureReason(res, new Date(2025, 11, 27))).toBeNull();
    });

    test('handles legacy closureDates array', () => {
        const res = {
            closureDates: [{ date: '2025-01-01', reason: 'New Year' }]
        };
        expect(getClosureReason(res, new Date(2025, 0, 1))).toBe('New Year');
    });

    test('returns null for resource with no closures', () => {
        expect(getClosureReason({}, new Date(2025, 6, 4))).toBeNull();
    });
});

// ============================================================
// migrateClosureDates
// ============================================================

describe('migrateClosureDates', () => {
    test('migrates legacy closureDates to closuresByYear', () => {
        const res = {
            closureDates: [
                { date: '2025-07-04', reason: 'July 4th' },
                { date: '2024-12-25', reason: 'Christmas' }
            ]
        };
        const result = migrateClosureDates(res);
        expect(result).toBe(true);
        expect(res.closureDates).toBeUndefined();
        expect(res.closuresByYear['2025']).toHaveLength(1);
        expect(res.closuresByYear['2024']).toHaveLength(1);
    });

    test('avoids duplicate entries during migration', () => {
        const res = {
            closuresByYear: { '2025': [{ date: '2025-07-04', reason: 'July 4th' }] },
            closureDates: [{ date: '2025-07-04', reason: 'July 4th' }]
        };
        migrateClosureDates(res);
        expect(res.closuresByYear['2025']).toHaveLength(1);
    });

    test('returns false when no migration needed', () => {
        const res = { closuresByYear: { '2025': [] } };
        expect(migrateClosureDates(res)).toBe(false);
    });

    test('initializes closuresByYear if missing', () => {
        const res = {};
        migrateClosureDates(res);
        expect(res.closuresByYear).toEqual({});
    });
});

// ============================================================
// getClosuresForYear / getAllClosures
// ============================================================

describe('getClosuresForYear', () => {
    test('returns closures for the specified year', () => {
        const res = {
            closuresByYear: {
                '2025': [{ date: '2025-07-04', reason: 'July 4th' }],
                '2024': [{ date: '2024-12-25', reason: 'Christmas' }]
            }
        };
        expect(getClosuresForYear(res, 2025)).toHaveLength(1);
        expect(getClosuresForYear(res, 2024)).toHaveLength(1);
        expect(getClosuresForYear(res, 2023)).toHaveLength(0);
    });

    test('returns empty array for resource with no closures', () => {
        expect(getClosuresForYear({}, 2025)).toEqual([]);
    });
});

describe('getAllClosures', () => {
    test('returns flat array of all closures across years', () => {
        const res = {
            closuresByYear: {
                '2025': [{ date: '2025-07-04' }],
                '2024': [{ date: '2024-12-25' }, { date: '2024-01-01' }]
            }
        };
        expect(getAllClosures(res)).toHaveLength(3);
    });

    test('returns empty array for resource with no closures', () => {
        expect(getAllClosures({})).toEqual([]);
    });
});

// ============================================================
// migrateSubRooms
// ============================================================

describe('migrateSubRooms', () => {
    test('migrates comma-separated string to array of objects', () => {
        const res = { subRooms: 'Room A, Room B, Room C' };
        const result = migrateSubRooms(res);
        expect(result).toBe(true);
        expect(res.subRooms).toHaveLength(3);
        expect(res.subRooms[0].name).toBe('Room A');
        expect(res.subRooms[1].name).toBe('Room B');
        expect(res.subRooms[2].name).toBe('Room C');
        expect(res.subRooms[0].active).toBe(true);
        expect(res.subRooms[0].displayOrder).toBe(0);
    });

    test('initializes empty array for empty/missing subRooms', () => {
        const res1 = {};
        migrateSubRooms(res1);
        expect(res1.subRooms).toEqual([]);

        const res2 = { subRooms: '' };
        migrateSubRooms(res2);
        expect(res2.subRooms).toEqual([]);
    });

    test('returns false when no migration needed', () => {
        const res = { subRooms: [{ name: 'Room A', active: true }] };
        expect(migrateSubRooms(res)).toBe(false);
    });
});

// ============================================================
// getActiveSubRooms
// ============================================================

describe('getActiveSubRooms', () => {
    test('returns only active sub-rooms with _arrayIndex', () => {
        const res = {
            subRooms: [
                { name: 'A', active: true, displayOrder: 0 },
                { name: 'B', active: false, displayOrder: 1 },
                { name: 'C', active: true, displayOrder: 2 }
            ]
        };
        const result = getActiveSubRooms(res);
        expect(result).toHaveLength(2);
        expect(result[0].name).toBe('A');
        expect(result[0]._arrayIndex).toBe(0);
        expect(result[1].name).toBe('C');
        expect(result[1]._arrayIndex).toBe(2);
    });

    test('sorts by displayOrder', () => {
        const res = {
            subRooms: [
                { name: 'C', active: true, displayOrder: 2 },
                { name: 'A', active: true, displayOrder: 0 },
                { name: 'B', active: true, displayOrder: 1 }
            ]
        };
        const result = getActiveSubRooms(res);
        expect(result[0].name).toBe('A');
        expect(result[1].name).toBe('B');
        expect(result[2].name).toBe('C');
    });

    test('returns empty array for no sub-rooms', () => {
        expect(getActiveSubRooms({})).toEqual([]);
        expect(getActiveSubRooms({ subRooms: [] })).toEqual([]);
    });
});

// ============================================================
// getSubRoomName
// ============================================================

describe('getSubRoomName', () => {
    test('returns sub-room name by index', () => {
        const res = {
            subRooms: [{ name: 'Lab A' }, { name: 'Lab B' }]
        };
        expect(getSubRoomName(res, 0)).toBe('Lab A');
        expect(getSubRoomName(res, 1)).toBe('Lab B');
    });

    test('falls back to "Room N" for missing index', () => {
        const res = { subRooms: [{ name: 'Lab A' }] };
        expect(getSubRoomName(res, 5)).toBe('Room 6');
    });

    test('falls back to "Room N" for non-array subRooms', () => {
        expect(getSubRoomName({}, 0)).toBe('Room 1');
    });
});

// ============================================================
// getNthWeekdayOfMonth
// ============================================================

describe('getNthWeekdayOfMonth', () => {
    test('finds 1st Monday of January 2025', () => {
        // Jan 2025: 1st is Wednesday, so 1st Monday is Jan 6
        const result = getNthWeekdayOfMonth(2025, 0, 1, 1);
        expect(result.getDate()).toBe(6);
        expect(result.getMonth()).toBe(0);
    });

    test('finds 3rd Thursday of November 2025 (Thanksgiving)', () => {
        // Nov 2025: 1st is Saturday, so Thursdays are: 6, 13, 20, 27
        const result = getNthWeekdayOfMonth(2025, 10, 4, 4);
        expect(result.getDate()).toBe(27);
    });

    test('returns null for non-existent 5th occurrence', () => {
        // Not every month has a 5th Monday
        const result = getNthWeekdayOfMonth(2025, 1, 1, 5); // Feb 2025
        expect(result).toBeNull();
    });
});

// ============================================================
// getLastWeekdayOfMonth
// ============================================================

describe('getLastWeekdayOfMonth', () => {
    test('finds last Friday of January 2025', () => {
        // Jan 31, 2025 is a Friday
        const result = getLastWeekdayOfMonth(2025, 0, 5);
        expect(result.getDate()).toBe(31);
    });

    test('finds last Monday of February 2025', () => {
        // Feb 2025: 28 days, Feb 28 is a Friday. Last Monday is Feb 24.
        const result = getLastWeekdayOfMonth(2025, 1, 1);
        expect(result.getDate()).toBe(24);
    });
});

// ============================================================
// isBookingLocked
// ============================================================

describe('isBookingLocked', () => {
    // Fixed "today": Wednesday Jan 8, 2025
    const today = new Date(2025, 0, 8);

    test('yesterday is locked', () => {
        const res = { viewMode: 'week' };
        // Jan 7 (Tuesday) - dayIndex 2 in week starting Jan 5
        expect(isBookingLocked('2025-01-05', 2, res, today)).toBe(true);
    });

    test('today is NOT locked', () => {
        const res = { viewMode: 'week' };
        // Jan 8 (Wednesday) - dayIndex 3 in week starting Jan 5
        expect(isBookingLocked('2025-01-05', 3, res, today)).toBe(false);
    });

    test('future day is NOT locked', () => {
        const res = { viewMode: 'week' };
        // Jan 9 (Thursday) - dayIndex 4 in week starting Jan 5
        expect(isBookingLocked('2025-01-05', 4, res, today)).toBe(false);
    });

    test('past day in same week is locked (week view)', () => {
        const res = { viewMode: 'week' };
        // Jan 5 (Sunday) is before Jan 8 (today), same week
        expect(isBookingLocked('2025-01-05', 0, res, today)).toBe(true);
    });

    test('past day in same week is locked (day view)', () => {
        const res = { viewMode: 'day' };
        // Jan 5 (Sunday) is before Jan 8 (today)
        expect(isBookingLocked('2025-01-05', 0, res, today)).toBe(true);
    });

    test('both view modes behave the same', () => {
        const week = { viewMode: 'week' };
        const day = { viewMode: 'day' };
        // Past day
        expect(isBookingLocked('2025-01-05', 1, week, today))
            .toBe(isBookingLocked('2025-01-05', 1, day, today));
        // Today
        expect(isBookingLocked('2025-01-05', 3, week, today))
            .toBe(isBookingLocked('2025-01-05', 3, day, today));
        // Future day
        expect(isBookingLocked('2025-01-05', 5, week, today))
            .toBe(isBookingLocked('2025-01-05', 5, day, today));
    });

    test('prior week is locked', () => {
        const res = { viewMode: 'week' };
        expect(isBookingLocked('2024-12-29', 0, res, today)).toBe(true);
    });

    test('cross-year boundary: Dec 31 locked when today is Jan 1', () => {
        const res = {};
        const jan1 = new Date(2025, 0, 1);
        // Dec 31 = week starting Dec 29, dayIndex 2
        expect(isBookingLocked('2024-12-29', 2, res, jan1)).toBe(true);
    });

    test('res parameter is ignored (viewMode has no effect)', () => {
        const noMode = {};
        const bogus = { viewMode: 'bogus' };
        expect(isBookingLocked('2025-01-05', 1, noMode, today))
            .toBe(isBookingLocked('2025-01-05', 1, bogus, today));
    });
});

// ============================================================
// isBookingAnonymized
// ============================================================

describe('isBookingAnonymized', () => {
    // Use a fixed "today" for deterministic tests: Wednesday Jan 8, 2025
    const today = new Date(2025, 0, 8);

    test('day view: past booking is anonymized', () => {
        const res = { viewMode: 'day' };
        // Jan 7 (yesterday) - dayIndex 2 means Tuesday in week starting Jan 5
        expect(isBookingAnonymized('2025-01-05', 2, res, today)).toBe(true);
    });

    test('day view: today booking is NOT anonymized', () => {
        const res = { viewMode: 'day' };
        // Jan 8 (today) - dayIndex 3 means Wednesday in week starting Jan 5
        expect(isBookingAnonymized('2025-01-05', 3, res, today)).toBe(false);
    });

    test('day view: future booking is NOT anonymized', () => {
        const res = { viewMode: 'day' };
        expect(isBookingAnonymized('2025-01-05', 4, res, today)).toBe(false);
    });

    test('week view: past day in current week IS anonymized', () => {
        const res = { viewMode: 'week' };
        // Jan 5 (Sunday) is before Jan 8 (today), even though same week
        expect(isBookingAnonymized('2025-01-05', 0, res, today)).toBe(true);
    });

    test('week view: today in current week is NOT anonymized', () => {
        const res = { viewMode: 'week' };
        // Jan 8 (Wednesday, today) - dayIndex 3 in week starting Jan 5
        expect(isBookingAnonymized('2025-01-05', 3, res, today)).toBe(false);
    });

    test('week view: booking in prior week IS anonymized', () => {
        const res = { viewMode: 'week' };
        // Week of Dec 29 is previous week
        expect(isBookingAnonymized('2024-12-29', 0, res, today)).toBe(true);
    });

    test('anonymityBufferMonths = 1: booking before cutoff IS anonymized', () => {
        const res = { anonymityBufferMonths: 1 };
        // Today: Jan 8, 2025. Cutoff: Dec 1, 2024.
        // Nov 15, 2024 is before cutoff → anonymized
        expect(isBookingAnonymized('2024-11-10', 5, res, today)).toBe(true);
    });

    test('anonymityBufferMonths = 1: booking after cutoff is NOT anonymized', () => {
        const res = { anonymityBufferMonths: 1 };
        // Today: Jan 8, 2025. Cutoff: Dec 1, 2024.
        // Dec 15, 2024 is after cutoff → NOT anonymized
        expect(isBookingAnonymized('2024-12-15', 0, res, today)).toBe(false);
    });

    test('anonymityBufferMonths = 3: uses month-based cutoff independent of viewMode', () => {
        const resWeek = { viewMode: 'week', anonymityBufferMonths: 3 };
        const resDay = { viewMode: 'day', anonymityBufferMonths: 3 };
        // Today: Jan 8, 2025. Cutoff: Oct 1, 2024.
        // Sep 15 is before cutoff → anonymized in BOTH modes
        expect(isBookingAnonymized('2024-09-15', 0, resWeek, today)).toBe(true);
        expect(isBookingAnonymized('2024-09-15', 0, resDay, today)).toBe(true);
        // Nov 15 is after cutoff → NOT anonymized in BOTH modes
        expect(isBookingAnonymized('2024-11-10', 5, resWeek, today)).toBe(false);
        expect(isBookingAnonymized('2024-11-10', 5, resDay, today)).toBe(false);
    });
});

// ============================================================
// checkTimeConflict
// ============================================================

describe('checkTimeConflict', () => {
    const bookings = {
        'res-1_2025-01-05_3_10': { duration: 1.5 },   // 10:00 - 11:30
        'res-1_2025-01-05_3_13': { duration: 1 },      // 1:00 - 2:00
        'res-1_2025-01-05_3_10_1': { duration: 1 }     // 10:00 - 11:00 in sub-room 1
    };

    test('detects overlap with existing booking', () => {
        // Trying to book 10:30 - 11:30 on day 3 (overlaps 10:00-11:30)
        const result = checkTimeConflict(10.5, 1, 3, null, bookings, 'res-1', '2025-01-05');
        expect(result.hasConflict).toBe(true);
    });

    test('allows booking in gap between existing bookings', () => {
        // 11:30 - 13:00 (between existing 10-11:30 and 13-14)
        const result = checkTimeConflict(11.5, 1.5, 3, null, bookings, 'res-1', '2025-01-05');
        expect(result.hasConflict).toBe(false);
    });

    test('allows booking on different day', () => {
        // 10:00 on day 4 (existing is on day 3)
        const result = checkTimeConflict(10, 1, 4, null, bookings, 'res-1', '2025-01-05');
        expect(result.hasConflict).toBe(false);
    });

    test('allows booking in different sub-room', () => {
        // 10:00 in sub-room 2 (existing is in null and sub-room 1)
        const result = checkTimeConflict(10, 1, 3, 2, bookings, 'res-1', '2025-01-05');
        expect(result.hasConflict).toBe(false);
    });

    test('excludes the specified slot from conflict check', () => {
        // 10:00 overlaps, but we're editing that exact booking
        const result = checkTimeConflict(10, 1.5, 3, null, bookings, 'res-1', '2025-01-05', 'res-1_2025-01-05_3_10');
        expect(result.hasConflict).toBe(false);
    });

    test('detects exact overlap (same time)', () => {
        const result = checkTimeConflict(10, 1, 3, null, bookings, 'res-1', '2025-01-05');
        expect(result.hasConflict).toBe(true);
    });

    test('no conflict when booking ends exactly when another starts', () => {
        // 9:00-10:00 ends exactly when 10:00-11:30 starts - no overlap
        const result = checkTimeConflict(9, 1, 3, null, bookings, 'res-1', '2025-01-05');
        expect(result.hasConflict).toBe(false);
    });
});

// ============================================================
// formatCosmeticTime
// ============================================================

describe('formatCosmeticTime', () => {
    test('applies offset when time equals dayEnd', () => {
        // 18.0 (6:00pm) with 10 min offset → 5:50pm
        expect(formatCosmeticTime(18, 18, 10)).toBe('5:50pm');
    });

    test('does not apply offset to non-closing times', () => {
        // 10:30am is not the closing time, should be unchanged
        expect(formatCosmeticTime(10.5, 18, 10)).toBe('10:30am');
    });

    test('returns normal time when cosmeticCloseMinutes is 0', () => {
        expect(formatCosmeticTime(18, 18, 0)).toBe('6:00pm');
    });

    test('handles 15 minute offset', () => {
        // 17.0 (5:00pm) with 15 min offset → 4:45pm
        expect(formatCosmeticTime(17, 17, 15)).toBe('4:45pm');
    });

    test('handles 5 minute offset', () => {
        // 20.0 (8:00pm) with 5 min offset → 7:55pm
        expect(formatCosmeticTime(20, 20, 5)).toBe('7:55pm');
    });

    test('does not affect times before closing', () => {
        expect(formatCosmeticTime(14.5, 18, 10)).toBe('2:30pm');
        expect(formatCosmeticTime(9, 18, 10)).toBe('9:00am');
    });
});

// ============================================================
// getCurrentTimeFloat
// ============================================================

describe('getCurrentTimeFloat', () => {
    test('converts midnight to 0', () => {
        expect(getCurrentTimeFloat(new Date(2025, 0, 1, 0, 0))).toBe(0);
    });

    test('converts whole hours', () => {
        expect(getCurrentTimeFloat(new Date(2025, 0, 1, 9, 0))).toBe(9);
        expect(getCurrentTimeFloat(new Date(2025, 0, 1, 14, 0))).toBe(14);
    });

    test('converts half hours', () => {
        expect(getCurrentTimeFloat(new Date(2025, 0, 1, 10, 30))).toBe(10.5);
    });

    test('converts quarter hours', () => {
        expect(getCurrentTimeFloat(new Date(2025, 0, 1, 10, 15))).toBe(10.25);
        expect(getCurrentTimeFloat(new Date(2025, 0, 1, 14, 45))).toBe(14.75);
    });

    test('converts arbitrary minutes', () => {
        // 10:07 → 10 + 7/60 ≈ 10.1167
        const result = getCurrentTimeFloat(new Date(2025, 0, 1, 10, 7));
        expect(result).toBeCloseTo(10.1167, 3);
    });

    test('defaults to current time when no argument', () => {
        const result = getCurrentTimeFloat();
        expect(typeof result).toBe('number');
        expect(result).toBeGreaterThanOrEqual(0);
        expect(result).toBeLessThan(24);
    });
});

// ============================================================
// normalizeStaffName
// ============================================================

describe('normalizeStaffName', () => {
    test('title-cases a lowercase name', () => {
        expect(normalizeStaffName('john smith')).toBe('John Smith');
    });

    test('title-cases an uppercase name', () => {
        expect(normalizeStaffName('JOHN SMITH')).toBe('John Smith');
    });

    test('title-cases mixed case', () => {
        expect(normalizeStaffName('jOHN sMITH')).toBe('John Smith');
    });

    test('trims leading and trailing whitespace', () => {
        expect(normalizeStaffName('  John  ')).toBe('John');
    });

    test('collapses internal whitespace', () => {
        expect(normalizeStaffName('John   Smith')).toBe('John Smith');
    });

    test('returns Unknown for empty string', () => {
        expect(normalizeStaffName('')).toBe('Unknown');
    });

    test('returns Unknown for whitespace-only string', () => {
        expect(normalizeStaffName('   ')).toBe('Unknown');
    });

    test('returns Unknown for null', () => {
        expect(normalizeStaffName(null)).toBe('Unknown');
    });

    test('returns Unknown for undefined', () => {
        expect(normalizeStaffName(undefined)).toBe('Unknown');
    });

    test('handles single word', () => {
        expect(normalizeStaffName('alice')).toBe('Alice');
    });
});

// ============================================================
// classifyResourceSnapshot
// ============================================================

describe('classifyResourceSnapshot', () => {
    test('non-empty list loads normally (never loaded before)', () => {
        expect(classifyResourceSnapshot([{ id: 'a' }], false)).toBe('load');
    });

    test('non-empty list loads normally (already loaded before)', () => {
        expect(classifyResourceSnapshot([{ id: 'a' }], true)).toBe('load');
    });

    test('empty list after data has loaded is a fault', () => {
        expect(classifyResourceSnapshot([], true)).toBe('fault');
    });

    test('empty list before anything loads is a genuine first run', () => {
        expect(classifyResourceSnapshot([], false)).toBe('first-run');
    });

    test('missing list (undefined) after load is a fault, not a reset', () => {
        expect(classifyResourceSnapshot(undefined, true)).toBe('fault');
    });

    test('missing list (undefined) on first run is first-run', () => {
        expect(classifyResourceSnapshot(undefined, false)).toBe('first-run');
    });

    test('null list after load is a fault', () => {
        expect(classifyResourceSnapshot(null, true)).toBe('fault');
    });

    test('malformed list (non-array) after load is a fault', () => {
        expect(classifyResourceSnapshot('oops', true)).toBe('fault');
        expect(classifyResourceSnapshot({ list: [] }, true)).toBe('fault');
    });
});

// ============================================================
// shouldPersistResourceList
// ============================================================

describe('shouldPersistResourceList', () => {
    test('allows writing a normal non-empty list', () => {
        expect(shouldPersistResourceList([{ id: 'a' }], true)).toBe(true);
        expect(shouldPersistResourceList([{ id: 'a' }], false)).toBe(true);
    });

    test('blocks an empty write once real resources have loaded', () => {
        expect(shouldPersistResourceList([], true)).toBe(false);
    });

    test('allows an empty write before anything has loaded (true first run)', () => {
        expect(shouldPersistResourceList([], false)).toBe(true);
    });

    test('allows an empty write when explicitly permitted', () => {
        expect(shouldPersistResourceList([], true, true)).toBe(true);
    });

    test('blocks non-array values regardless of state', () => {
        expect(shouldPersistResourceList(undefined, false)).toBe(false);
        expect(shouldPersistResourceList(null, true)).toBe(false);
        expect(shouldPersistResourceList('oops', false)).toBe(false);
    });
});

// ============================================================
// getDaysFromToday
// ============================================================
describe('getDaysFromToday', () => {
    // Friday, Nov 13 2026; its week starts Sunday Nov 8.
    const now = new Date(2026, 10, 13, 15, 30);

    test('returns 0 for today', () => {
        expect(getDaysFromToday('2026-11-08', 5, now)).toBe(0);
    });

    test('returns 1 for tomorrow', () => {
        expect(getDaysFromToday('2026-11-08', 6, now)).toBe(1);
    });

    test('returns negative numbers for past days', () => {
        expect(getDaysFromToday('2026-11-08', 4, now)).toBe(-1);
        expect(getDaysFromToday('2026-11-01', 5, now)).toBe(-7);
    });

    test('counts across week boundaries', () => {
        expect(getDaysFromToday('2026-11-15', 0, now)).toBe(2);
        expect(getDaysFromToday('2026-11-15', 5, now)).toBe(7);
    });

    test('ignores time of day', () => {
        expect(getDaysFromToday('2026-11-08', 6, new Date(2026, 10, 13, 0, 0))).toBe(1);
        expect(getDaysFromToday('2026-11-08', 6, new Date(2026, 10, 13, 23, 59))).toBe(1);
    });

    test('is exact across a daylight-saving change', () => {
        // US clocks fall back Nov 1 2026 and spring forward Mar 14 2027.
        expect(getDaysFromToday('2026-11-01', 1, new Date(2026, 9, 31, 12, 0))).toBe(2);
        expect(getDaysFromToday('2027-03-14', 1, new Date(2027, 2, 13, 12, 0))).toBe(2);
    });

    test('counts across a year boundary', () => {
        expect(getDaysFromToday('2026-12-27', 5, new Date(2026, 11, 31, 9, 0))).toBe(1);
    });

    test('accepts a string dayIndex', () => {
        expect(getDaysFromToday('2026-11-08', '6', now)).toBe(1);
    });
});

// ============================================================
// isPresenceHoldFresh
// ============================================================
describe('isPresenceHoldFresh', () => {
    const now = 1000000;
    const ttl = 90000;

    test('fresh when the heartbeat is recent', () => {
        expect(isPresenceHoldFresh(now - 1000, now, ttl)).toBe(true);
    });

    test('fresh exactly at the ttl boundary', () => {
        expect(isPresenceHoldFresh(now - ttl, now, ttl)).toBe(true);
    });

    test('stale once past the ttl', () => {
        expect(isPresenceHoldFresh(now - ttl - 1, now, ttl)).toBe(false);
    });

    test('stale when there is no timestamp yet', () => {
        expect(isPresenceHoldFresh(null, now, ttl)).toBe(false);
        expect(isPresenceHoldFresh(undefined, now, ttl)).toBe(false);
        expect(isPresenceHoldFresh(NaN, now, ttl)).toBe(false);
    });

    test('a heartbeat slightly ahead of the local clock still counts', () => {
        expect(isPresenceHoldFresh(now + 5000, now, ttl)).toBe(true);
    });
});

describe('formatHoursFraction', () => {
    test('whole hours stay plain', () => {
        expect(formatHoursFraction(3)).toBe('3');
        expect(formatHoursFraction(0)).toBe('0');
    });
    test('quarter hours become fractions', () => {
        expect(formatHoursFraction(5.75)).toBe('5\u00BE');
        expect(formatHoursFraction(1.25)).toBe('1\u00BC');
        expect(formatHoursFraction(8.5)).toBe('8\u00BD');
    });
    test('under an hour shows the fraction alone', () => {
        expect(formatHoursFraction(0.5)).toBe('\u00BD');
        expect(formatHoursFraction(0.25)).toBe('\u00BC');
    });
    test('large totals keep the fraction', () => {
        expect(formatHoursFraction(150.75)).toBe('150\u00BE');
    });
    test('float noise from summing quarters still reads as a quarter', () => {
        expect(formatHoursFraction(0.1 + 0.2 + 0.2 + 0.25)).toBe('\u00BE');
    });
    test('non-quarter values fall back to two decimals', () => {
        expect(formatHoursFraction(3.6)).toBe('3.6');
        expect(formatHoursFraction(2.333333)).toBe('2.33');
    });
    test('non-numbers give an empty string', () => {
        expect(formatHoursFraction(NaN)).toBe('');
        expect(formatHoursFraction(undefined)).toBe('');
        expect(formatHoursFraction('5')).toBe('');
    });
});

describe('getQuietDayCutoff', () => {
    test('quiet line is half the room\'s typical day', () => {
        expect(STATS_QUIET_DAY_FRACTION).toBe(0.5);
        expect(getQuietDayCutoff([10, 30, 50])).toEqual({ medianPct: 30, cutoffPct: 15 });
    });
    test('even count uses the mean of the middle two', () => {
        expect(getQuietDayCutoff([60, 20, 40, 80])).toEqual({ medianPct: 50, cutoffPct: 25 });
    });
    test('rounds the cutoff to a whole percent', () => {
        expect(getQuietDayCutoff([29]).cutoffPct).toBe(15); // 14.5 rounds up
        expect(getQuietDayCutoff([28.6]).cutoffPct).toBe(14);
    });
    test('a room whose typical day is empty marks nothing quiet', () => {
        expect(getQuietDayCutoff([0, 0, 0, 40]).cutoffPct).toBe(0);
    });
    test('a busy room gets a higher line than the old fixed 30%', () => {
        expect(getQuietDayCutoff([70, 80, 90]).cutoffPct).toBe(40);
    });
    test('no days, junk values, or a non-array give 0', () => {
        expect(getQuietDayCutoff([])).toEqual({ medianPct: 0, cutoffPct: 0 });
        expect(getQuietDayCutoff(null)).toEqual({ medianPct: 0, cutoffPct: 0 });
        expect(getQuietDayCutoff([NaN, undefined, 20]).medianPct).toBe(20);
    });
    test('does not reorder the caller\'s array', () => {
        const pcts = [50, 10, 30];
        getQuietDayCutoff(pcts);
        expect(pcts).toEqual([50, 10, 30]);
    });
});

describe('classifyDayFullness', () => {
    test('full threshold is 75%', () => {
        expect(STATS_FULL_DAY_PCT).toBe(75);
    });
    test('at or above the full threshold is full', () => {
        expect(classifyDayFullness(7.5, 10, true, 15)).toBe('full');
        expect(classifyDayFullness(10, 10, true, 15)).toBe('full');
        expect(classifyDayFullness(4.5, 5, true, 15)).toBe('full'); // a short Sunday can be full
    });
    test('just under the full threshold is normal', () => {
        expect(classifyDayFullness(7.25, 10, true, 15)).toBe('normal');
    });
    test('below the quiet cutoff is quiet once the day is over', () => {
        expect(classifyDayFullness(1, 10, true, 15)).toBe('quiet');
        expect(classifyDayFullness(0, 10, true, 15)).toBe('quiet');
    });
    test('exactly at the quiet cutoff is normal', () => {
        expect(classifyDayFullness(1.5, 10, true, 15)).toBe('normal');
    });
    test('the cutoff follows the room: 30% is quiet only where days usually run fuller', () => {
        expect(classifyDayFullness(3, 10, true, 15)).toBe('normal');
        expect(classifyDayFullness(3, 10, true, 40)).toBe('quiet');
    });
    test('no cutoff marks nothing quiet', () => {
        expect(classifyDayFullness(0, 10, true, 0)).toBe('normal');
        expect(classifyDayFullness(0, 10, true)).toBe('normal');
    });
    test('today and future days are never quiet, but can be full', () => {
        expect(classifyDayFullness(0, 10, false, 15)).toBe('normal');
        expect(classifyDayFullness(1, 10, false, 15)).toBe('normal');
        expect(classifyDayFullness(8, 10, false, 15)).toBe('full');
    });
    test('no open hours is normal', () => {
        expect(classifyDayFullness(2, 0, true, 15)).toBe('normal');
        expect(classifyDayFullness(0, undefined, true, 15)).toBe('normal');
    });
});

describe('monthCalendarCells', () => {
    test('always 42 cells', () => {
        for (let m = 0; m < 12; m++) expect(monthCalendarCells(2026, m)).toHaveLength(42);
    });
    test('month starting on Sunday has no lead blanks', () => {
        const cells = monthCalendarCells(2026, 1); // Feb 1 2026 is a Sunday
        expect(cells.slice(0, 3)).toEqual([1, 2, 3]);
        expect(cells[27]).toBe(28);
        expect(cells.slice(28).every(c => c === 0)).toBe(true);
    });
    test('lead blanks match the weekday of the 1st', () => {
        const cells = monthCalendarCells(2026, 0); // Jan 1 2026 is a Thursday
        expect(cells.slice(0, 5)).toEqual([0, 0, 0, 0, 1]);
    });
    test('a month that needs six weeks uses the last row', () => {
        const cells = monthCalendarCells(2026, 7); // Aug 1 2026 is a Saturday
        expect(cells[6]).toBe(1);
        expect(cells[36]).toBe(31);
        expect(cells[37]).toBe(0);
    });
    test('leap-year February has 29 days', () => {
        expect(Math.max(...monthCalendarCells(2028, 1))).toBe(29);
        expect(Math.max(...monthCalendarCells(2026, 1))).toBe(28);
    });
    test('every day appears once, in order', () => {
        const days = monthCalendarCells(2026, 9).filter(Boolean);
        expect(days).toEqual(Array.from({ length: 31 }, (_, i) => i + 1));
    });
});

describe('getNowFlashWindow', () => {
    test('window is one hour', () => {
        expect(NOW_FLASH_WINDOW_HOURS).toBe(1);
    });
    test('quarter-hour rooms snap back to the current 15-minute slot', () => {
        expect(getNowFlashWindow(14 + 50 / 60, 10, 20, true)).toEqual({ start: 14.75, end: 15.75 });
        expect(getNowFlashWindow(14.25, 10, 20, true)).toEqual({ start: 14.25, end: 15.25 });
    });
    test('half-hour rooms snap back to the current 30-minute slot', () => {
        expect(getNowFlashWindow(14 + 50 / 60, 10, 20, false)).toEqual({ start: 14.5, end: 15.5 });
        expect(getNowFlashWindow(14 + 10 / 60, 10, 20, false)).toEqual({ start: 14, end: 15 });
    });
    test('clipped to closing time', () => {
        expect(getNowFlashWindow(19.6, 10, 20, false)).toEqual({ start: 19.5, end: 20 });
    });
    test('clipped to opening time when the grid starts off-slot', () => {
        expect(getNowFlashWindow(10.3, 10.25, 18, false)).toEqual({ start: 10.25, end: 11 });
    });
    test('outside opening hours gives null', () => {
        expect(getNowFlashWindow(9.5, 10, 20, true)).toBeNull();
        expect(getNowFlashWindow(20, 10, 20, true)).toBeNull();
        expect(getNowFlashWindow(NaN, 10, 20, true)).toBeNull();
    });
});

describe('getGridStartHour', () => {
    test('ignores a closed day saved as 0-0 (the drag-highlight bug)', () => {
        expect(getGridStartHour([0,0, 10,18, 10,20, 10,18, 10,18, 10,17, 10,17])).toBe(10);
    });
    test('uses the earliest opening hour among open days', () => {
        expect(getGridStartHour([12,17, 10,18, 9,20, 10,18, 10,18, 10,17, 10,17])).toBe(9);
    });
    test('ignores closed days whatever value they were saved with', () => {
        expect(getGridStartHour([8,8, 10,18, 10,18, 10,18, 10,18, 10,18, 11,11])).toBe(10);
    });
    test('falls back to 9 when every day is closed, like renderGrid()', () => {
        expect(getGridStartHour([0,0, 0,0, 0,0, 0,0, 0,0, 0,0, 0,0])).toBe(9);
    });
});

describe('nameWords', () => {
    test('lowercases, strips accents and punctuation', () => {
        expect(nameWords('  José   García-López ')).toEqual(['jose', 'garcia', 'lopez']);
        expect(nameWords('Lopez, M.')).toEqual(['lopez', 'm']);
    });
    test("drops apostrophes instead of splitting on them", () => {
        expect(nameWords("O'Brien")).toEqual(['obrien']);
        expect(nameWords('O\u2019Brien')).toEqual(['obrien']);
    });
    test('keeps non-Latin letters', () => {
        expect(nameWords('Đặng Thị')).toEqual(['đang', 'thi']);
        expect(nameWords('王 小明')).toEqual(['王', '小明']);
    });
    test('empty or non-string input gives no words', () => {
        expect(nameWords('')).toEqual([]);
        expect(nameWords('  ...  ')).toEqual([]);
        expect(nameWords(null)).toEqual([]);
        expect(nameWords(42)).toEqual([]);
    });
});

describe('namesLookAlike', () => {
    test('strict: same words in order, ignoring case, accents, punctuation', () => {
        expect(namesLookAlike('Maria Lopez', 'maria  lopez', 'strict')).toBe(true);
        expect(namesLookAlike('María López', 'Maria Lopez.', 'strict')).toBe(true);
        expect(namesLookAlike('Lopez, Maria', 'Maria Lopez', 'strict')).toBe(false);
        expect(namesLookAlike('M. Lopez', 'Maria Lopez', 'strict')).toBe(false);
    });
    test('standard: any word order', () => {
        expect(namesLookAlike('Lopez, Maria', 'Maria Lopez', 'standard')).toBe(true);
    });
    test('standard: extra words still match on two shared words', () => {
        expect(namesLookAlike('Maria Lopez (tutoring)', 'Maria Lopez', 'standard')).toBe(true);
        expect(namesLookAlike('Maria Lopez Garcia', 'Maria Garcia', 'standard')).toBe(true);
    });
    test('standard: initials agree with a shared surname or first name', () => {
        expect(namesLookAlike('M. Lopez', 'Maria Lopez', 'standard')).toBe(true);
        expect(namesLookAlike('Maria Lopez', 'Lopez, M', 'standard')).toBe(true);
        expect(namesLookAlike('Maria L.', 'Maria Lopez', 'standard')).toBe(true);
        expect(namesLookAlike('C. Lopez', 'Maria Lopez', 'standard')).toBe(false);
    });
    test('first name + last initial (the desk convention)', () => {
        // matches
        expect(namesLookAlike('Maria L', 'Maria L', 'strict')).toBe(true);
        expect(namesLookAlike('Maria L.', 'maria l', 'strict')).toBe(true);
        expect(namesLookAlike('Maria L', 'Maria L (tutoring)', 'standard')).toBe(true);
        expect(namesLookAlike('Maria L - 2 people', 'Maria L', 'standard')).toBe(true);
        expect(namesLookAlike('Maria L', 'L. Maria', 'standard')).toBe(true);
        expect(namesLookAlike('Maria L', 'Maria Lopez', 'standard')).toBe(true);
        expect(namesLookAlike('Maria L', 'Mario L', 'loose')).toBe(true);
        // different initial or different first name: no match
        expect(namesLookAlike('Maria L', 'Maria C', 'standard')).toBe(false);
        expect(namesLookAlike('Maria L', 'Maria C (tutoring)', 'loose')).toBe(false);
        expect(namesLookAlike('Maria L', 'Maria Chen', 'standard')).toBe(false);
        expect(namesLookAlike('Maria L', 'Carlos L', 'loose')).toBe(false);
        expect(namesLookAlike('Maria L', 'Mario L', 'standard')).toBe(false);
        // strict stays strict
        expect(namesLookAlike('Maria L', 'Maria L (tutoring)', 'strict')).toBe(false);
    });
    test('standard: a one-word name matches a longer name containing it', () => {
        expect(namesLookAlike('Lopez', 'Maria Lopez', 'standard')).toBe(true);
        expect(namesLookAlike('maria', 'Maria Lopez', 'standard')).toBe(true);
    });
    test('standard: one shared word between two full names is not enough', () => {
        expect(namesLookAlike('Maria Lopez', 'Maria Chen', 'standard')).toBe(false);
        expect(namesLookAlike('Maria Lopez', 'Carlos Lopez', 'standard')).toBe(false);
    });
    test('standard: filler words do not count as shared', () => {
        expect(namesLookAlike('Friends of the Library', 'Friends of San Rafael', 'standard')).toBe(false);
        expect(namesLookAlike('Friends of the Library', 'friends of library', 'standard')).toBe(true);
    });
    test('standard: a lone initial never matches by itself', () => {
        expect(namesLookAlike('M', 'Maria Lopez', 'standard')).toBe(false);
    });
    test('standard: typos do not match', () => {
        expect(namesLookAlike('Jon Smith', 'John Smith', 'standard')).toBe(false);
    });
    test('loose: small typos match', () => {
        expect(namesLookAlike('Jon Smith', 'John Smith', 'loose')).toBe(true);
        expect(namesLookAlike('Lopes, Maria', 'Maria Lopez', 'loose')).toBe(true);
        expect(namesLookAlike('Christopher Nguyen', 'Kristopher Nguyen', 'loose')).toBe(true);
    });
    test('loose: very short words still need to be exact', () => {
        expect(namesLookAlike('Al Smith', 'Ed Smith', 'loose')).toBe(false);
    });
    test('unknown sensitivity behaves like standard', () => {
        expect(namesLookAlike('Lopez, Maria', 'Maria Lopez')).toBe(true);
        expect(namesLookAlike('Jon Smith', 'John Smith', 'bogus')).toBe(false);
    });
    test('empty names never match', () => {
        expect(namesLookAlike('', 'Maria Lopez', 'loose')).toBe(false);
        expect(namesLookAlike('Maria Lopez', undefined, 'loose')).toBe(false);
    });
});

describe('findSameDayNameMatches', () => {
    const bookings = {
        'res-a_2026-11-29_2_10': { name: 'Maria Lopez', duration: 1 },
        'res-a_2026-11-29_2_14_1': { name: 'lopez, maria', duration: 2 },
        'res-a_2026-11-29_2_9_0': { name: 'M. Lopez', duration: 0.5 },
        'res-a_2026-11-29_2_15_0': { name: 'Carlos Lopez', duration: 1 },
        'res-a_2026-11-29_2_16_0': { name: 'Anonymized Patron', duration: 1, isScrubbed: true },
        'res-a_2026-11-29_3_10': { name: 'Maria Lopez', duration: 1 },          // other day
        'res-a_2026-12-06_2_10': { name: 'Maria Lopez', duration: 1 },          // other week
        'res-b_2026-11-29_2_10': { name: 'Maria Lopez', duration: 1 }           // other resource
    };
    const opts = { resId: 'res-a', weekKey: '2026-11-29', dayIndex: 2, excludeId: 'res-a_2026-11-29_2_12_0' };

    test('finds similar names on the same resource and day, across sub-rooms, sorted by time', () => {
        const m = findSameDayNameMatches('Maria Lopez', bookings, opts);
        expect(m.map(x => x.id)).toEqual([
            'res-a_2026-11-29_2_9_0',
            'res-a_2026-11-29_2_10',
            'res-a_2026-11-29_2_14_1'
        ]);
        expect(m[0]).toEqual({ id: 'res-a_2026-11-29_2_9_0', name: 'M. Lopez', start: 9, duration: 0.5, subIndex: 0 });
        expect(m[1].subIndex).toBeNull();
    });
    test('respects sensitivity', () => {
        const m = findSameDayNameMatches('Maria Lopez', bookings, { ...opts, sensitivity: 'strict' });
        expect(m.map(x => x.id)).toEqual(['res-a_2026-11-29_2_10']);
    });
    test('skips the slot being booked', () => {
        const m = findSameDayNameMatches('Maria Lopez', bookings, { ...opts, excludeId: 'res-a_2026-11-29_2_10' });
        expect(m.map(x => x.id)).not.toContain('res-a_2026-11-29_2_10');
    });
    test('skips scrubbed bookings', () => {
        expect(findSameDayNameMatches('Anonymized Patron', bookings, opts)).toEqual([]);
    });
    test('does not confuse day 1 with days 10+ style prefixes', () => {
        const m = findSameDayNameMatches('Maria Lopez', { 'res-a_2026-11-29_1_10': { name: 'Maria Lopez', duration: 1 } },
            { ...opts, dayIndex: 1 });
        expect(m).toHaveLength(1);
    });
    test('empty name or no bookings gives no matches', () => {
        expect(findSameDayNameMatches('', bookings, opts)).toEqual([]);
        expect(findSameDayNameMatches('Maria Lopez', null, opts)).toEqual([]);
        expect(findSameDayNameMatches('Maria Lopez', {}, opts)).toEqual([]);
    });
});
