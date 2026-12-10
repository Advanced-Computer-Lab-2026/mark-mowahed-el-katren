import { useCallback, useState } from "react";
import { Car, CheckCircle2, Info, Search } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";
import { Button, Dialog, EmptyState, ErrorState, FormField, LoadingState } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import {
    DIRECTION_LABELS, fitBadge, formatRideDate, journeyPhrase, todayDate,
} from "./carpoolsShared.js";
import NeedRideDialog from "./NeedRideDialog.jsx";
import "./Carpools.css";

// The schedule context, as one explaining line above the results.
function ContextBanner({ context }) {
    if (!context) return null;
    if (context.status === "ready") {
        return (
            <p className="carpool-context">
                On <strong>{context.weekday}</strong> you start at <strong>{context.firstClassStart}</strong> and finish
                at <strong>{context.lastClassEnd}</strong>. A morning ride fits if it gets you in before your first class;
                a return ride fits if it leaves after your last.
                {context.biweeklyAssumed ? " Some classes are every other week; those are assumed to meet this week." : ""}
            </p>
        );
    }
    const messages = {
        no_class: `You have no classes on ${context.weekday}, so any ride works — pick what suits you.`,
        no_schedule: `You have no processed schedule for ${context.termName ?? "this term"} yet, so rides below aren't matched to your classes.`,
        outside_term: "This date is outside any teaching term, so there are no classes to match rides against.",
    };
    return <p className="carpool-context">{messages[context.status] ?? ""}</p>;
}

function FitNote({ fit }) {
    const Icon = fit.fits === true ? CheckCircle2 : Info;
    const tone = fit.fits === true ? "carpool-fit-yes" : "carpool-fit-no";
    return (
        <p className={`carpool-fit ${tone}`}>
            <Icon size={15} aria-hidden="true" />
            <span>{fit.reason}</span>
        </p>
    );
}

function RideCard({ ride, commitment, onRequest }) {
    const { badge, label } = fitBadge(ride.fit);
    const myBooking = ride.myBooking;
    const otherSeat = !myBooking && commitment?.seat;
    const driving = !myBooking && commitment?.driving;
    const canRequest = !myBooking && !otherSeat && !driving && ride.seatsRemaining > 0 && !ride.departed;

    let footerNote = null;
    if (myBooking?.status === "pending") footerNote = "You have asked for a seat. Waiting for the driver.";
    else if (myBooking?.status === "approved") footerNote = "You have a seat on this ride.";
    else if (myBooking?.status === "invited") footerNote = "The driver invited you. Answer it in My journeys.";
    else if (otherSeat) footerNote = `You already have a seat on ${otherSeat.driverName ? `${otherSeat.driverName}'s` : "another"} ${otherSeat.departureTime} ride this direction. See My journeys.`;
    else if (driving) footerNote = "You are driving your own ride this direction today.";
    else if (ride.departed) footerNote = "This ride has already left.";
    else if (ride.seatsRemaining === 0) footerNote = "This ride is full.";

    return (
        <article className="card carpool-card">
            <div className="carpool-card-header">
                <div className="carpool-card-title">
                    <strong>{ride.driver?.fullName ?? "A student"}</strong>
                    <span className="carpool-card-journey">{journeyPhrase(ride)}</span>
                </div>
                <div className="carpool-card-badges">
                    {label && <span className={`badge ${badge}`}>{label}</span>}
                </div>
            </div>
            <div className="carpool-card-body">
                <dl className="carpool-facts">
                    <div><dt>Leaves</dt><dd>{ride.departureTime}</dd></div>
                    <div><dt>Pickup area</dt><dd>{ride.pickupPoint?.label}</dd></div>
                    {ride.meetingNote && <div><dt>Meeting place</dt><dd>{ride.meetingNote}</dd></div>}
                    <div><dt>Seats left</dt><dd>{ride.seatsRemaining} of {ride.seatsTotal}</dd></div>
                    {ride.driver?.email && <div><dt>Contact</dt><dd className="carpool-contact">{ride.driver.email}</dd></div>}
                </dl>
                {ride.fit && <FitNote fit={ride.fit} />}
            </div>
            <div className="carpool-card-footer">
                <span className="carpool-card-footer-note">{footerNote}</span>
                <div className="carpool-card-actions">
                    {canRequest && <Button variant="primary" onClick={() => onRequest(ride)}>Request a seat</Button>}
                </div>
            </div>
        </article>
    );
}

export default function CarpoolsPage() {
    const [filters, setFilters] = useState({ date: todayDate(), direction: "", pickupPoint: "" });
    const [requesting, setRequesting] = useState(null); // the ride a seat is being requested for
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);
    const [posting, setPosting] = useState(false);

    const pickup = useLoad((signal) => axiosClient.get("/carpool/pickup-points", { signal }).then((r) => r.data), {
        fallback: "We could not load the pickup areas.",
    });

    const loadMatches = useCallback((signal) => {
        const params = { date: filters.date };
        if (filters.direction) params.direction = filters.direction;
        if (filters.pickupPoint) params.pickupPoint = filters.pickupPoint;
        return axiosClient.get("/carpool/matches", { params, signal }).then((r) => r.data);
    }, [filters]);
    const matches = useLoad(loadMatches, { key: JSON.stringify(filters), fallback: "We could not load rides." });

    function update(field, value) {
        setFilters((current) => ({ ...current, [field]: value }));
    }

    function openRequest(ride) {
        setRequesting(ride);
        setMessage("");
    }

    async function submitRequest() {
        setBusy(true);
        try {
            await axiosClient.post(`/carpool/rides/${requesting._id}/bookings`, { message: message.trim() || undefined });
            setRequesting(null);
        } catch {
            // The popup already reported it; reload so seat counts and any lost seat are up to date.
        } finally {
            setBusy(false);
            matches.reload();
        }
    }

    const directions = pickup.data?.directions ?? Object.entries(DIRECTION_LABELS).map(([key, labelText]) => ({ key, label: labelText }));
    const pickupPoints = pickup.data?.pickupPoints ?? [];

    return (
        <div className="carpool-page">
            <WorkspaceHeader
                workspace="carpool"
                title="Find a ride"
                actions={<Button icon={Car} onClick={() => setPosting(true)}>I need a ride</Button>}
            />

            <div className="carpool-filters">
                <FormField label="Day">
                    <input type="date" value={filters.date} min={todayDate()} onChange={(event) => update("date", event.target.value)} />
                </FormField>
                <FormField label="Direction">
                    <select value={filters.direction} onChange={(event) => update("direction", event.target.value)}>
                        <option value="">Both directions</option>
                        {directions.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
                    </select>
                </FormField>
                <FormField label="Pickup area">
                    <select value={filters.pickupPoint} onChange={(event) => update("pickupPoint", event.target.value)}>
                        <option value="">Any area</option>
                        {pickupPoints.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
                    </select>
                </FormField>
            </div>

            {!filters.date
                ? <EmptyState icon={Search} title="Pick a day" description="Choose the day you need a ride." />
                : matches.error
                    ? <ErrorState message={matches.error} onRetry={matches.reload} />
                    : !matches.data
                        ? <LoadingState label="Finding rides..." />
                        : <>
                            <ContextBanner context={matches.data.context} />
                            {matches.data.rides.length === 0
                                ? <EmptyState
                                    icon={Car}
                                    title="No rides on this day yet"
                                    description="No other student is offering a seat for this day and filter. Post “I need a ride” and a driver can invite you."
                                    action={<Button icon={Car} onClick={() => setPosting(true)}>I need a ride</Button>}
                                />
                                : <div className="carpool-list">
                                    {matches.data.rides.map((ride) => (
                                        <RideCard key={ride._id} ride={ride} commitment={matches.data.commitments?.[ride.direction]} onRequest={openRequest} />
                                    ))}
                                </div>}
                        </>}

            <Dialog
                open={Boolean(requesting)}
                onClose={() => setRequesting(null)}
                title="Request a seat"
                busy={busy}
                footer={<>
                    <Button onClick={() => setRequesting(null)} disabled={busy}>Cancel</Button>
                    <Button variant="primary" onClick={submitRequest} loading={busy}>Send request</Button>
                </>}
            >
                {requesting && <div className="carpool-form">
                    <p>
                        Ask {requesting.driver?.fullName ?? "the driver"} for a seat on their ride {journeyPhrase(requesting)} on {formatRideDate(requesting.rideDate)},
                        leaving at {requesting.departureTime}. They approve or reject it.
                    </p>
                    <FormField label="Note to the driver" description="Optional. For example, your exact meeting spot.">
                        <textarea rows={3} maxLength={300} value={message} onChange={(event) => setMessage(event.target.value)} data-autofocus />
                    </FormField>
                </div>}
            </Dialog>

            <NeedRideDialog
                open={posting}
                onClose={() => setPosting(false)}
                pickupPoints={pickupPoints}
                directions={directions}
                defaultDate={filters.date}
                defaultDirection={filters.direction}
                onPosted={() => { setPosting(false); matches.reload(); }}
            />
        </div>
    );
}
