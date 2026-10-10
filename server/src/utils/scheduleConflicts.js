export function findScheduleClash(sessions) {
    for (let i = 0; i < sessions.length; i += 1) {
        for (let j = i + 1; j < sessions.length; j += 1) {
            const first = sessions[i];
            const second = sessions[j];
            if (
                first.day === second.day &&
                first.startTime < second.endTime &&
                second.startTime < first.endTime
            ) {
                return { first, second };
            }
        }
    }
    return null;
}
