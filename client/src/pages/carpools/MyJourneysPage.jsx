import { useCallback, useState } from "react";
import { CalendarClock, Inbox } from "lucide-react";
import axiosClient from "../../api/axiosClient.js";
import WorkspaceHeader from "../../components/patterns/WorkspaceHeader.jsx";
import { Button, EmptyState, ErrorState, LoadingState, useConfirm } from "../../components/ui";
import useLoad from "../../hooks/useLoad.js";
import { BOOKING_STATUS, REQUEST_STATUS, formatRideDate, journeyPhrase } from "./carpoolsShared.js";
import "./Carpools.css";

const WHEN_TABS = [
    { key: "upcoming", label: "Upcoming" },
    { key: "past", label: "Past" },
];

function StatusBadge({ map, status }) {
    const entry = map[status];
    if (!entry) return null;
    return <span className={`badge ${entry.badge}`}>{entry.label}</span>;
}

function BookingCard({ booking, onWithdraw, onAccept, onDecline, busyId }) {
    const ride = booking.ride;
    if (!ride) return null;
    const busy = busyId === booking._id;
    return (
        <article className="card carpool-card">
            <div className="carpool-card-header">
                <div className="carpool-card-title">
                    <strong>{ride.driver?.fullName ?? "A driver"}</strong>
                    <span className="carpool-card-journey">{journeyPhrase(ride)} · {formatRideDate(ride.rideDate)}</span>
                </div>
                <div className="carpool-card-badges"><StatusBadge map={BOOKING_STATUS} status={booking.status} /></div>
            </div>
            <div className="carpool-card-body">
                <dl className="carpool-facts">
                    <div><dt>Leaves</dt><dd>{ride.departureTime}</dd></div>
                    <div><dt>Pickup area</dt><dd>{ride.pickupPoint?.label}</dd></div>
                    {ride.meetingNote && <div><dt>Meeting place</dt><dd>{ride.meetingNote}</dd></div>}
                    {ride.driver?.email && <div><dt>Contact the driver</dt><dd className="carpool-contact">{ride.driver.email}</dd></div>}
                </dl>
            </div>
            {!ride.departed && ["pending", "approved", "invited"].includes(booking.status) && (
                <div className="carpool-card-footer">
                    <span className="carpool-card-footer-note" />
                    <div className="carpool-card-actions">
                        {booking.status === "invited" && <>
                            <Button onClick={() => onDecline(booking)} disabled={busy}>Decline</Button>
                            <Button variant="primary" onClick={() => onAccept(booking)} loading={busy}>Accept seat</Button>
                        </>}
                        {["pending", "approved"].includes(booking.status) && (
                            <Button variant="outline-danger" onClick={() => onWithdraw(booking)} disabled={busy}>
                                {booking.status === "approved" ? "Give up seat" : "Withdraw request"}
                            </Button>
                        )}
                    </div>
                </div>
            )}
        </article>
    );
}

function PostCard({ post, onCancel, onAccept, onDecline, busyId }) {
    const invitations = (post.invitations ?? []).filter((invitation) => invitation.status === "invited");
    return (
        <article className="card carpool-card">
            <div className="carpool-card-header">
                <div className="carpool-card-title">
                    <strong>{journeyPhrase(post)}</strong>
                    <span className="carpool-card-journey">{formatRideDate(post.rideDate)} · {post.earliestTime}–{post.latestTime}</span>
                </div>
                <div className="carpool-card-badges"><StatusBadge map={REQUEST_STATUS} status={post.status} /></div>
            </div>
            <div className="carpool-card-body">
                {post.note && <p>{post.note}</p>}
                {invitations.length === 0
                    ? <p className="carpool-card-footer-note">
                        {post.status === "open" ? "No invitations yet. A driver going your way can invite you." : "No open invitations."}
                    </p>
                    : invitations.map((invitation) => (
                        <div key={invitation._id} className="carpool-passenger-row">
                            <div className="carpool-passenger-row-main">
                                <strong>{invitation.ride?.driver?.fullName ?? "A driver"}</strong>
                                <span>
                                    {invitation.ride ? `Leaves ${invitation.ride.departureTime} ${journeyPhrase(invitation.ride)}` : "Invited you to a ride"}
                                </span>
                            </div>
                            <div className="carpool-card-actions">
                                <Button onClick={() => onDecline(invitation)} disabled={busyId === invitation._id}>Decline</Button>
                                <Button variant="primary" onClick={() => onAccept(invitation)} loading={busyId === invitation._id}>Accept</Button>
                            </div>
                        </div>
                    ))}
            </div>
            {post.status === "open" && (
                <div className="carpool-card-footer">
                    <span className="carpool-card-footer-note" />
                    <div className="carpool-card-actions">
                        <Button variant="outline-danger" onClick={() => onCancel(post)} disabled={busyId === post._id}>Cancel request</Button>
                    </div>
                </div>
            )}
        </article>
    );
}

export default function MyJourneysPage() {
    const [when, setWhen] = useState("upcoming");
    const [busyId, setBusyId] = useState(null);
    const confirm = useConfirm();

    const loadBookings = useCallback((signal) =>
        axiosClient.get("/carpool/bookings/mine", { params: { when }, signal }).then((r) => r.data), [when]);
    const loadPosts = useCallback((signal) =>
        axiosClient.get("/carpool/requests/mine", { params: { when }, signal }).then((r) => r.data), [when]);
    const bookings = useLoad(loadBookings, { key: `bookings-${when}`, fallback: "We could not load your seats." });
    const posts = useLoad(loadPosts, { key: `posts-${when}`, fallback: "We could not load your ride requests." });

    async function run(id, action, reloaders) {
        setBusyId(id);
        try {
            await action();
        } catch {
            // Reported by the popup; reload below so the lists reflect the server.
        } finally {
            setBusyId(null);
            reloaders.forEach((reload) => reload());
        }
    }

    const acceptInvitation = (booking) => run(booking._id, () => axiosClient.put(`/carpool/bookings/${booking._id}/accept`), [bookings.reload, posts.reload]);
    const declineInvitation = (booking) => run(booking._id, () => axiosClient.put(`/carpool/bookings/${booking._id}/decline`), [bookings.reload, posts.reload]);

    async function withdraw(booking) {
        const approved = booking.status === "approved";
        const ok = await confirm({
            title: approved ? "Give up your seat?" : "Withdraw your request?",
            message: approved
                ? "You will lose this seat and the driver is told. You can request another ride."
                : "The driver will no longer see your request.",
            confirmLabel: approved ? "Give up seat" : "Withdraw",
            danger: true,
        });
        if (!ok) return;
        run(booking._id, () => axiosClient.put(`/carpool/bookings/${booking._id}/withdraw`), [bookings.reload, posts.reload]);
    }

    async function cancelPost(post) {
        const ok = await confirm({
            title: "Cancel this ride request?",
            message: "Drivers will no longer be able to invite you for this journey. Any open invitations are closed.",
            confirmLabel: "Cancel request",
            danger: true,
        });
        if (!ok) return;
        run(post._id, () => axiosClient.put(`/carpool/requests/${post._id}/cancel`), [posts.reload]);
    }

    // An open invitation is shown under its "I need a ride" post below, so keep it out of Seats to
    // avoid showing it twice. A seat the student requested, or an accepted invitation, still shows here.
    const bookingList = (bookings.data?.bookings ?? []).filter(
        (booking) => !(booking.source === "driver_invitation" && booking.status === "invited")
    );
    const postList = posts.data?.requests ?? [];

    return (
        <div className="carpool-page">
            <WorkspaceHeader workspace="carpool" title="My journeys" />
            <div className="carpool-filters">
                {WHEN_TABS.map((tab) => (
                    <Button key={tab.key} variant={when === tab.key ? "primary" : "outline"} onClick={() => setWhen(tab.key)}>{tab.label}</Button>
                ))}
            </div>

            <section className="carpool-section">
                <div className="carpool-section-head">
                    <h2>Seats</h2>
                </div>
                {bookings.error
                    ? <ErrorState message={bookings.error} onRetry={bookings.reload} />
                    : !bookings.data
                        ? <LoadingState label="Loading your seats..." />
                        : bookingList.length === 0
                            ? <EmptyState icon={CalendarClock} title="No seats here" description={when === "upcoming" ? "You have no upcoming seats, requests or invitations. Find a ride to get started." : "No past seats."} />
                            : <div className="carpool-list">
                                {bookingList.map((booking) => (
                                    <BookingCard key={booking._id} booking={booking} busyId={busyId}
                                        onWithdraw={withdraw} onAccept={acceptInvitation} onDecline={declineInvitation} />
                                ))}
                            </div>}
            </section>

            <section className="carpool-section">
                <div className="carpool-section-head">
                    <h2>“I need a ride” posts</h2>
                </div>
                {posts.error
                    ? <ErrorState message={posts.error} onRetry={posts.reload} />
                    : !posts.data
                        ? <LoadingState label="Loading your requests..." />
                        : postList.length === 0
                            ? <EmptyState icon={Inbox} title="No ride requests" description={when === "upcoming" ? "You have no open ride requests. Post one from Find a ride." : "No past ride requests."} />
                            : <div className="carpool-list">
                                {postList.map((post) => (
                                    <PostCard key={post._id} post={post} busyId={busyId}
                                        onCancel={cancelPost} onAccept={acceptInvitation} onDecline={declineInvitation} />
                                ))}
                            </div>}
            </section>
        </div>
    );
}
