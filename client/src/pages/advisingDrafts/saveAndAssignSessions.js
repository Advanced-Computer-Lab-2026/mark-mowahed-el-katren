// Save course selection first; reserve seats only with the returned current version.
export async function saveAndAssignSessions({ client, scheduleId, offeringId, choice, draft, selectedCourses, hasChanges, onSaved }) {
    let current = draft;
    if (hasChanges) {
        const { data } = await client.put(`/advising-schedules/${scheduleId}`, {
            selectedCourses,
            expectedUpdatedAt: current.updatedAt,
        });
        current = data.schedule;
        onSaved(current);
    }
    const { data } = await client.put(`/advising-schedules/${scheduleId}/offerings/${offeringId}/sessions`, {
        ...choice,
        expectedUpdatedAt: current.updatedAt,
    });
    onSaved(data.schedule);
    return data;
}
