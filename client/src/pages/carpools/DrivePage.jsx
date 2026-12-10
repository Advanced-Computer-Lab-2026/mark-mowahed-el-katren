import { useCallback, useState } from "react";
import { Car, Users } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";
import { Button, Dialog, EmptyState, ErrorState, FormField, LoadingState, useConfirm } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { BOOKING_STATUS, formatRideDate, journeyPhrase } from "./carpoolsShared.js";
import OfferRideDialog from "./OfferRideDialog.jsx";
import "./Carpools.css";

function RideCard({ ride, onDecide, onCancel, busyId }) {
    const pending = (ride.bookings ?? []).filter((booking) => booking.status === "pending");
    const approved = (ride.bookings ?? []).filter((booking) => booking.status === "approved");
    const full = ride.seatsRemaining === 0;
    return (
        <article className="card carpool-card">
            <div className="carpool-card-header">
                <div className="carpool-card-title">
                    <strong>{journeyPhrase(ride)}</strong>
                    <span className="carpool-card-journey">{formatRideDate(ride.rideDate)} · leaves {ride.departureTime}</span>
                </div>
                <div className="carpool-card-badges">
                    <span className="badge">{ride.seatsRemaining} of {ride.seatsTotal} free</span>
                    {ride.status === "cancelled" && <span className="badge badge-danger">Cancelled</span>}
                </div>
            </div>
            <div className="carpool-card-body">
                {ride.meetingNote && <p className="carpool-card-footer-note">Meeting place: {ride.meetingNote}</p>}
                {pending.length === 0 && approved.length === 0
                    ? <p className="carpool-card-footer-note">No seat requests yet.</p>
                    : <>
                        {pending.map((booking) => (
                            <div key={booking._id} className="carpool-passenger-row">
                                <div className="carpool-passenger-row-main">
                                    <strong>{booking.passenger?.fullName ?? "A student"}</strong>
                                    <span>{booking.message || "Wants a seat"}</span>
                                </div>
                                <div className="carpool-card-actions">
                                    {full && <span className="carpool-card-footer-note">No seats left</span>}
                                    <Button onClick={() => onDecide(booking, "reject")} disabled={busyId === booking._id}>Reject</Button>
                                    {!full && <Button variant="success" onClick={() => onDecide(booking, "approve")} loading={busyId === booking._id}>Approve</Button>}
                                </div>
                            </div>
                        ))}
                        {approved.map((booking) => (
                            <div key={booking._id} className="carpool-passenger-row">
                                <div className="carpool-passenger-row-main">
                                    <strong>{booking.passenger?.fullName ?? "A passenger"}</strong>
                                    <span className="carpool-contact">{booking.passenger?.email ?? "Seat confirmed"}</span>
                                </div>
                                <span className={`badge ${BOOKING_STATUS.approved.badge}`}>{BOOKING_STATUS.approved.label}</span>
                            </div>
                        ))}
                    </>}
            </div>
            {ride.status === "open" && !ride.departed && (
                <div className="carpool-card-footer">
                    <span className="carpool-card-footer-note" />
                    <div className="carpool-card-actions">
                        <Button variant="outline-danger" onClick={() => onCancel(ride)} disabled={busyId === ride._id}>Cancel ride</Button>
                    </div>
                </div>
            )}
        </article>
    );
}

function PostCard({ post, eligibleRides, onInvite, busyId }) {
    const invited = post.myInvitation && post.myInvitation.status === "invited";
    return (
        <article className="card carpool-card">
            <div className="carpool-card-header">
                <div className="carpool-card-title">
                    <strong>{post.passenger?.fullName ?? "A student"}</strong>
                    <span className="carpool-card-journey">{journeyPhrase(post)} · {formatRideDate(post.rideDate)} · {post.earliestTime}–{post.latestTime}</span>
                </div>
            </div>
            {post.note && <div className="carpool-card-body"><p>{post.note}</p></div>}
            <div className="carpool-card-footer">
                <span className="carpool-card-footer-note">
                    {invited ? "You invited them already." : eligibleRides.length === 0 ? "Offer a ride on this day and direction to invite them." : ""}
                </span>
                <div className="carpool-card-actions">
                    {!invited && eligibleRides.length > 0 && (
                        <Button variant="primary" onClick={() => onInvite(post, eligibleRides)} disabled={busyId === post._id}>Invite to my ride</Button>
                    )}
                </div>
            </div>
        </article>
    );
}

export default function DrivePage() {
    const [when, setWhen] = useState("upcoming");
    const [offering, setOffering] = useState(false);
    const [invite, setInvite] = useState(null); // { post, rides }
    const [selectedRideId, setSelectedRideId] = useState("");
    const [inviteMessage, setInviteMessage] = useState("");
    const [busyId, setBusyId] = useState(null);
    const confirm = useConfirm();

    const pickup = useLoad((signal) => axiosClient.get("/carpool/pickup-points", { signal }).then((r) => r.data));
    const loadRides = useCallback((signal) => axiosClient.get("/carpool/rides/mine", { params: { when }, signal }).then((r) => r.data), [when]);
    const rides = useLoad(loadRides, { key: `rides-${when}`, fallback: "We could not load your rides." });
    // Eligibility for inviting a poster needs upcoming rides even while My rides shows Past.
    const upcoming = useLoad((signal) => axiosClient.get("/carpool/rides/mine", { params: { when: "upcoming" }, signal }).then((r) => r.data));
    const posts = useLoad((signal) => axiosClient.get("/carpool/requests", { signal }).then((r) => r.data), { fallback: "We could not load ride requests." });

    const myOpenRides = (upcoming.data?.rides ?? []).filter((ride) => ride.status === "open" && !ride.departed && ride.seatsRemaining > 0);

    async function run(id, action, reloaders) {
        setBusyId(id);
        try {
            await action();
        } catch {
            // Reported by the popup; reload below.
        } finally {
            setBusyId(null);
            reloaders.forEach((reload) => reload());
        }
    }

    const decide = (booking, action) => run(booking._id, () => axiosClient.put(`/carpool/bookings/${booking._id}/decision`, { action }), [rides.reload, upcoming.reload]);

    async function cancelRide(ride) {
        const ok = await confirm({
            title: "Cancel this ride?",
            message: "Every passenger's booking is closed and they are told. This can't be undone.",
            confirmLabel: "Cancel ride",
            danger: true,
        });
        if (!ok) return;
        run(ride._id, () => axiosClient.put(`/carpool/rides/${ride._id}/cancel`), [rides.reload, upcoming.reload, posts.reload]);
    }

    function openInvite(post, eligibleRides) {
        setInvite({ post, rides: eligibleRides });
        setSelectedRideId(eligibleRides[0]?._id ?? "");
        setInviteMessage("");
    }

    async function sendInvite() {
        if (!selectedRideId) return;
        const post = invite.post;
        setBusyId(post._id);
        try {
            await axiosClient.post(`/carpool/requests/${post._id}/invitations`, { rideId: selectedRideId, message: inviteMessage.trim() || undefined });
            setInvite(null);
        } catch {
            // Reported by the popup.
        } finally {
            setBusyId(null);
            posts.reload();
            rides.reload();
            upcoming.reload();
        }
    }

    const directions = pickup.data?.directions ?? [];
    const pickupPoints = pickup.data?.pickupPoints ?? [];
    const rideList = rides.data?.rides ?? [];
    const postList = posts.data?.requests ?? [];

    return (
        <div className="carpool-page">
            <WorkspaceHeader
                workspace="carpool"
                title="Drive"
                actions={<Button variant="primary" icon={Car} onClick={() => setOffering(true)}>Offer a ride</Button>}
            />

            <section className="carpool-section">
                <div className="carpool-section-head">
                    <h2>My rides</h2>
                    <div className="carpool-card-actions">
                        <Button variant={when === "upcoming" ? "primary" : "outline"} onClick={() => setWhen("upcoming")}>Upcoming</Button>
                        <Button variant={when === "past" ? "primary" : "outline"} onClick={() => setWhen("past")}>Past</Button>
                    </div>
                </div>
                {rides.error
                    ? <ErrorState message={rides.error} onRetry={rides.reload} />
                    : !rides.data
                        ? <LoadingState label="Loading your rides..." />
                        : rideList.length === 0
                            ? <EmptyState icon={Car} title="No rides" description={when === "upcoming" ? "You have no upcoming rides. Offer one so students can ask for a seat." : "No past rides."} />
                            : <div className="carpool-list">
                                {rideList.map((ride) => <RideCard key={ride._id} ride={ride} busyId={busyId} onDecide={decide} onCancel={cancelRide} />)}
                            </div>}
            </section>

            <section className="carpool-section">
                <div className="carpool-section-head">
                    <h2>Students looking for a ride</h2>
                </div>
                {posts.error
                    ? <ErrorState message={posts.error} onRetry={posts.reload} />
                    : !posts.data
                        ? <LoadingState label="Loading ride requests..." />
                        : postList.length === 0
                            ? <EmptyState icon={Users} title="No one is looking right now" description="When a student posts “I need a ride”, they appear here and you can invite them onto a ride." />
                            : <div className="carpool-list">
                                {postList.map((post) => (
                                    <PostCard
                                        key={post._id}
                                        post={post}
                                        busyId={busyId}
                                        eligibleRides={myOpenRides.filter((ride) => ride.rideDate === post.rideDate && ride.direction === post.direction)}
                                        onInvite={openInvite}
                                    />
                                ))}
                            </div>}
            </section>

            <OfferRideDialog
                open={offering}
                onClose={() => setOffering(false)}
                pickupPoints={pickupPoints}
                directions={directions}
                defaultDate=""
                onOffered={() => { setOffering(false); rides.reload(); upcoming.reload(); posts.reload(); }}
            />

            <Dialog
                open={Boolean(invite)}
                onClose={() => setInvite(null)}
                title="Invite to a ride"
                busy={busyId === invite?.post?._id}
                footer={<>
                    <Button onClick={() => setInvite(null)} disabled={busyId === invite?.post?._id}>Cancel</Button>
                    <Button variant="primary" onClick={sendInvite} loading={busyId === invite?.post?._id} disabled={!selectedRideId}>Send invitation</Button>
                </>}
            >
                {invite && <div className="carpool-form">
                    <p>Invite {invite.post.passenger?.fullName ?? "this student"} onto one of your rides on {formatRideDate(invite.post.rideDate)}. They accept or decline it.</p>
                    <FormField label="Your ride">
                        <select value={selectedRideId} onChange={(event) => setSelectedRideId(event.target.value)} data-autofocus>
                            {invite.rides.map((ride) => (
                                <option key={ride._id} value={ride._id}>
                                    Leaves {ride.departureTime} from {ride.pickupPoint?.label} · {ride.seatsRemaining} free
                                </option>
                            ))}
                        </select>
                    </FormField>
                    <FormField label="Note" description="Optional, at most 300 characters.">
                        <textarea rows={2} maxLength={300} value={inviteMessage} onChange={(event) => setInviteMessage(event.target.value)} />
                    </FormField>
                </div>}
            </Dialog>
        </div>
    );
}
