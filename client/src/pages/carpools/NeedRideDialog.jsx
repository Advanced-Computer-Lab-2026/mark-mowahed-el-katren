import { useEffect, useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Button, Dialog, FormField } from "../../components/ui";
import { requestError, todayDate } from "./carpoolsShared.js";

const EMPTY = { rideDate: "", direction: "", pickupPoint: "", earliestTime: "", latestTime: "", note: "", repeatWeeklyUntil: "" };

function validate(form) {
    const errors = {};
    if (!form.rideDate) errors.rideDate = "Choose the day you need a ride.";
    if (!form.direction) errors.direction = "Choose a direction.";
    if (!form.pickupPoint) errors.pickupPoint = "Choose a pickup area.";
    if (!form.earliestTime) errors.earliestTime = "Set the earliest you can leave.";
    if (!form.latestTime) errors.latestTime = "Set the latest you can leave.";
    if (form.earliestTime && form.latestTime && form.earliestTime > form.latestTime) {
        errors.latestTime = "The latest time must be the same as or after the earliest.";
    }
    if (form.repeatWeeklyUntil && form.rideDate && form.repeatWeeklyUntil < form.rideDate) {
        errors.repeatWeeklyUntil = "The repeat-until date must be on or after the day.";
    }
    return errors;
}

/** Posts an "I need a ride" request so a driver can invite the student onto a ride. */
export default function NeedRideDialog({ open, onClose, pickupPoints, directions, defaultDate, defaultDirection, onPosted }) {
    const [form, setForm] = useState(EMPTY);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            setForm({ ...EMPTY, rideDate: defaultDate || "", direction: defaultDirection || "" });
            setErrors({});
        }
    }, [open, defaultDate, defaultDirection]);

    function update(field, value) {
        setForm((current) => ({ ...current, [field]: value }));
    }

    async function submit() {
        const found = validate(form);
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        setBusy(true);
        try {
            await axiosClient.post("/carpool/requests", {
                rideDate: form.rideDate,
                direction: form.direction,
                pickupPoint: form.pickupPoint,
                earliestTime: form.earliestTime,
                latestTime: form.latestTime,
                note: form.note.trim() || undefined,
                repeatWeeklyUntil: form.repeatWeeklyUntil || undefined,
            });
            onPosted();
        } catch (error) {
            setErrors({ form: requestError(error, "The ride request could not be posted.") });
        } finally {
            setBusy(false);
        }
    }

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title="Post “I need a ride”"
            busy={busy}
            footer={<>
                <Button onClick={onClose} disabled={busy}>Cancel</Button>
                <Button variant="primary" onClick={submit} loading={busy}>Post request</Button>
            </>}
        >
            <form className="carpool-form" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
                <p>Drivers going your way can invite you onto a ride. You accept or decline each invitation.</p>
                <div className="carpool-form-row">
                    <FormField label="Day" required error={errors.rideDate}>
                        <input type="date" value={form.rideDate} min={todayDate()} onChange={(event) => update("rideDate", event.target.value)} data-autofocus />
                    </FormField>
                    <FormField label="Direction" required error={errors.direction}>
                        <select value={form.direction} onChange={(event) => update("direction", event.target.value)}>
                            <option value="">Choose...</option>
                            {directions.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
                        </select>
                    </FormField>
                </div>
                <FormField label="Pickup area" required error={errors.pickupPoint}>
                    <select value={form.pickupPoint} onChange={(event) => update("pickupPoint", event.target.value)}>
                        <option value="">Choose...</option>
                        {pickupPoints.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
                    </select>
                </FormField>
                <div className="carpool-form-row">
                    <FormField label="Earliest you can leave" required error={errors.earliestTime}>
                        <input type="time" value={form.earliestTime} onChange={(event) => update("earliestTime", event.target.value)} />
                    </FormField>
                    <FormField label="Latest you can leave" required error={errors.latestTime}>
                        <input type="time" value={form.latestTime} onChange={(event) => update("latestTime", event.target.value)} />
                    </FormField>
                </div>
                <FormField label="Repeat weekly until" description="Optional. Posts the same request for this weekday each week up to this date." error={errors.repeatWeeklyUntil}>
                    <input type="date" value={form.repeatWeeklyUntil} min={form.rideDate || todayDate()} onChange={(event) => update("repeatWeeklyUntil", event.target.value)} />
                </FormField>
                <FormField label="Note" description="Optional, at most 300 characters." error={errors.note}>
                    <textarea rows={2} maxLength={300} value={form.note} onChange={(event) => update("note", event.target.value)} />
                </FormField>
                {errors.form && <p className="field-error">{errors.form}</p>}
            </form>
        </Dialog>
    );
}
