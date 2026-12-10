import React from 'react';
import './GucCalendar.css';

const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];
const PERIODS = ["First Period", "Second Period", "Third Period", "Fourth Period", "Fifth Period"];
const GROUP_PREFIXES = { lecture: "L", tutorial: "T", lab: "LB" };

// "Lecture L1", "Tutorial T3", "Lab LB2". Pages pass the type in either case.
function sessionLabel(type, group) {
    const name = type ? type.charAt(0).toUpperCase() + type.slice(1).toLowerCase() : "";
    const prefix = GROUP_PREFIXES[type.toLowerCase()];
    return [name, group && `${prefix ?? ""}${group}`].filter(Boolean).join(" ");
}

export default function GucCalendar({ sessions, onSessionClick }) {
    // Map sessions to day and period
    const getPeriodIndex = (startTime) => {
        if (!startTime) return 0;
        const [hh, mm] = startTime.split(':').map(Number);
        if (hh < 10) return 0; // ~ 08:30
        if (hh < 11 || (hh === 11 && mm < 30)) return 1; // ~ 10:00
        if (hh < 13 || (hh === 13 && mm < 30)) return 2; // ~ 11:45
        if (hh < 15 || (hh === 15 && mm < 30)) return 3; // ~ 13:45
        return 4; // ~ 15:30+
    };

    // Organize sessions into a grid [dayIndex][periodIndex] = array of sessions
    const grid = DAYS.map(() => PERIODS.map(() => []));
    
    (sessions || []).forEach(session => {
        const dayIndex = DAYS.indexOf(session.day);
        if (dayIndex !== -1) {
            const periodIndex = getPeriodIndex(session.start || session.startTime);
            if (periodIndex >= 0 && periodIndex < 5) {
                grid[dayIndex][periodIndex].push(session);
            }
        }
    });

    return (
        <div className="guc-calendar-container">
            <table className="guc-calendar" aria-label="Weekly schedule">
                <thead>
                    <tr>
                        <th className="day-col-header" scope="col"><span className="sr-only">Day</span></th>
                        {PERIODS.map(period => (
                            <th key={period} scope="col">{period}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {DAYS.map((day, dayIndex) => {
                        const dayPeriods = grid[dayIndex];
                        // check if whole day is free
                        const isDayFree = dayPeriods.every(p => p.length === 0);

                        return (
                            <tr key={day}>
                                <th className="day-name" scope="row">{day}</th>
                                {isDayFree ? (
                                    <td colSpan={5} className="free-cell free-day">
                                        <div className="free-content">Free</div>
                                    </td>
                                ) : (
                                    dayPeriods.map((periodSessions, pIndex) => (
                                        <td key={pIndex} className={periodSessions.length === 0 ? "free-cell" : "session-cell-container"}>
                                            {periodSessions.length === 0 ? (
                                                <div className="free-content">Free</div>
                                            ) : (
                                                <div className="stacked-sessions">
                                                    {periodSessions.map((session, sIndex) => {
                                                        const group = session.groupNumber || "";
                                                        const room = session.location || session.room || "";
                                                        const code = session.course || session.courseCode || "";
                                                        const type = session.type || "";
                                                        const label = sessionLabel(type, group);
                                                        const isConflict = session.conflict;
                                                        
                                                        return (
                                                            <div 
                                                                key={sIndex} 
                                                                className={`guc-session-block ${isConflict ? 'has-conflict' : ''} ${session.preview ? 'is-preview' : ''} ${onSessionClick ? 'is-clickable' : ''}`}
                                                                onClick={() => onSessionClick && onSessionClick(session.offeringId)}
                                                                onKeyDown={onSessionClick ? (event) => {
                                                                    if (event.key === "Enter" || event.key === " ") {
                                                                        event.preventDefault();
                                                                        onSessionClick(session.offeringId);
                                                                    }
                                                                } : undefined}
                                                                role={onSessionClick ? "button" : undefined}
                                                                tabIndex={onSessionClick ? 0 : undefined}
                                                                aria-label={onSessionClick ? `${code} ${label}, ${day}, room ${room}. Open course details` : undefined}
                                                            >
                                                                <div className="guc-session-room">{room}</div>
                                                                <div className="guc-session-course">
                                                                    <strong>{code}</strong><br/>
                                                                    <span>{label}</span>
                                                                    {session.isBiweekly && <div className="guc-session-biweekly">Bi-weekly</div>}
                                                                    {isConflict && <div className="guc-session-clash">Clash</div>}
                                                                    {session.preview && <div className="guc-session-preview">Not assigned yet</div>}
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </td>
                                    ))
                                )}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
