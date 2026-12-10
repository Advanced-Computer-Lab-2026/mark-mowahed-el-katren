import { useEffect, useState } from "react";
import axiosClient from "../../api/axiosClient.js";
import { Button, Dialog, FormField } from "../../components/ui";
import { requestError, todayDate } from "./carpoolsShared.js";

const EMPTY = { rideDate: "", direction: "", pickupPoint: "", departureTime: "", seatsTotal: "3", meetingNote: "", repeatWeeklyUntil: "" };

function validate(form) {
    const errors = {};
    if (!form.rideDate) errors.rideDate = "Choose the day of the ride.";
    if (!form.direction) errors.direction = "Choose a direction.";
    if (!form.pickupPoint) errors.pickupPoint = "Choose a pickup area.";
    if (!form.departureTime) errors.departureTime = "Set when you leave.";
    const seats = Number(form.seatsTotal);
    if (!Number.isInteger(seats) || seats < 1 || seats > 6) errors.seatsTotal = "Offer between 1 and 6 seats.";
    if (form.repeatWeeklyUntil && form.rideDate && form.repeatWeeklyUntil < form.rideDate) {
        errors.repeatWeeklyUntil = "The repeat-until date must be on or after the ride day.";
    }
    return errors;
}

/** Offers seats on a ride for one journey (or several, with "repeat weekly"). */
export default function OfferRideDialog({ open, onClose, pickupPoints, directions, defaultDate, onOffered }) {
    const [form, setForm] = useState(EMPTY);
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (open) {
            setForm({ ...EMPTY, rideDate: defaultDate || "" });
            setErrors({});
        }
    }, [open, defaultDate]);

    function update(field, value) {
        setForm((current) => ({ ...current, [field]: value }));
    }

    async function submit() {
        const found = validate(form);
        setErrors(found);
        if (Object.keys(found).length > 0) return;
        setBusy(true);
        try {
            await axiosClient.post("/carpool/rides", {
                rideDate: form.rideDate,
                direction: form.direction,
                pickupPoint: form.pickupPoint,
                departureTime: form.departureTime,
                seatsTotal: Number(form.seatsTotal),
                meetingNote: form.meetingNote.trim() || undefined,
                repeatWeeklyUntil: form.repeatWeeklyUntil || undefined,
            });
            onOffered();
        } catch (error) {
            setErrors({ form: requestError(error, "The ride could not be offered.") });
        } finally {
            setBusy(false);
        }
    }

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title="Offer a ride"
            busy={busy}
            footer={<>
                <Button onClick={onClose} disabled={busy}>Cancel</Button>
                <Button variant="primary" onClick={submit} loading={busy}>Offer ride</Button>
            </>}
        >
            <form className="carpool-form" noValidate onSubmit={(event) => { event.preventDefault(); submit(); }}>
                <p>Passengers ask for a seat and you approve or reject each one. Your email is shared only once you approve a seat.</p>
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
                <div className="carpool-form-row">
                    <FormField label="Pickup area" required error={errors.pickupPoint}>
                        <select value={form.pickupPoint} onChange={(event) => update("pickupPoint", event.target.value)}>
                            <option value="">Choose...</option>
                            {pickupPoints.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
                        </select>
                    </FormField>
                    <FormField label="Departure time" required error={errors.departureTime}>
                        <input type="time" value={form.departureTime} onChange={(event) => update("departureTime", event.target.value)} />
                    </FormField>
                </div>
                <FormField label="Seats offered" required error={errors.seatsTotal}>
                    <input type="number" min={1} max={6} value={form.seatsTotal} onChange={(event) => update("seatsTotal", event.target.value)} />
                </FormField>
                <FormField label="Repeat weekly until" description="Optional. Offers the same ride each week up to this date." error={errors.repeatWeeklyUntil}>
                    <input type="date" value={form.repeatWeeklyUntil} min={form.rideDate || todayDate()} onChange={(event) => update("repeatWeeklyUntil", event.target.value)} />
                </FormField>
                <FormField label="Meeting place" description="Optional, at most 300 characters. For example, “Gate 6, by the pharmacy”." error={errors.meetingNote}>
                    <textarea rows={2} maxLength={300} value={form.meetingNote} onChange={(event) => update("meetingNote", event.target.value)} />
                </FormField>
                {errors.form && <p className="field-error">{errors.form}</p>}
            </form>
        </Dialog>
    );
}
