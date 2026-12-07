# Carpooling contract (Sprint 3)

**Backend: Member 2.** Ride offers, seat bookings, driver approval, "I need a ride" posts, driver invitations and seat counts.
**Matching and screens: Member 8.** Matching journeys against class times, and every student carpool screen.

This document is the agreement between the two. The backend is built and tested (see [verification.md](verification.md)). Change the contract here first if either side needs something different.

## Decisions

- **Rides are per day, not weekly.** A student's return time can change from one week to the next (a quiz, a cancelled lecture), so each date is its own ride with its own seats and bookings. "Repeat weekly until" only creates several rides at once; each one is still cancelled, booked and left on its own.
- **Morning and return journeys are separate rides** (`direction`: `to_campus` or `from_campus`), so students who arrive together can return separately.
- **Fixed pickup areas.** A ride or post names one area from a fixed list (`GET /pickup-points`). The exact meeting place goes in a free-text note.
- **Two ways to get a seat.** A passenger asks for a seat on an offered ride and the driver approves it. Or a student posts "I need a ride", a driver invites them onto one of the driver's rides, and the student accepts.
- **Students only** (normal and advising). Staff get 403.
- **Contact details** (GUC email) are shown between a driver and a passenger only once the seat is approved. Before that, each side sees only the other's name.

## Data

All dates are Cairo calendar days (`YYYY-MM-DD`). All times are Cairo wall-clock times (`HH:MM`, 24-hour). A journey has **departed** once its date has passed, or it is today and its time has passed. Departed journeys can't be booked, approved, joined or cancelled.

### RideOffer (`models/RideOffer.js`)

| Field | Meaning |
|---|---|
| `driver` | The student offering seats |
| `rideDate`, `direction`, `departureTime` | When it leaves (from the area for `to_campus`, from campus for `from_campus`) |
| `pickupPoint` | Area key from the fixed list |
| `meetingNote` | Optional exact meeting place, at most 300 characters |
| `seatsTotal` | 1 to 6 |
| `seatsTaken` | Approved passengers. Changed only by the backend, inside transactions |
| `status` | `open` or `cancelled` |
| `seriesId` | Shared by rides created together with "repeat weekly" |

A driver has at most one open ride per day and direction.

### RideBooking (`models/RideBooking.js`)

One passenger on one ride.

| Status | Meaning |
|---|---|
| `pending` | The passenger asked for a seat; waiting for the driver |
| `invited` | The driver invited the passenger (answering their post); waiting for the passenger |
| `approved` | The passenger has a seat |
| `rejected` | The driver said no to a `pending` request |
| `declined` | The passenger said no to an invitation, or cancelled the post it answered |
| `withdrawn` | The passenger left (`pending` or `approved`), the driver took back an invitation, or the passenger got a seat elsewhere for the same journey (`closedReason: "matched_elsewhere"`) |
| `cancelled` | The driver cancelled the ride |

`source` is `passenger` or `driver_invitation`. `closedReason` says who or what closed it.

A passenger has at most one active booking per ride, and at most **one approved seat per day and direction**. The database enforces both.

### RideRequest (`models/RideRequest.js`): "I need a ride"

| Field | Meaning |
|---|---|
| `passenger`, `rideDate`, `direction`, `pickupPoint` | The journey needed |
| `earliestTime`, `latestTime` | The window the student can leave in |
| `note` | Optional, at most 300 characters |
| `status` | `open`, `matched` (the student holds an approved seat for that journey, by either route) or `cancelled` |
| `matchedBooking` | The approved booking that matched it |

A student has at most one open or matched post per day and direction. A matched post goes back to `open` if that seat is lost (the passenger leaves, or the ride is cancelled).

## API

Base path `/api/carpool`. Every endpoint needs a student's token. Errors are `{ status: "error", message }` with a sentence the screen can show as-is.

### Reference

| Method and path | Returns |
|---|---|
| `GET /pickup-points` | `{ pickupPoints: [{ key, label }], directions: [{ key, label }] }` |

### Ride offers

| Method and path | Body or query | Notes |
|---|---|---|
| `POST /rides` | `{ rideDate, direction, pickupPoint, departureTime, seatsTotal, meetingNote?, repeatWeeklyUntil? }` | 201 `{ message, rides: [ride] }`. Repeat covers at most 16 dates; rides at most 180 days ahead. 409 if the driver already drives, or holds a seat, on any of those dates and that direction |
| `GET /rides` | `?date=&direction=&pickupPoint=&page=&limit=` | Other drivers' open rides with a free seat that haven't departed, earliest first. 20 per page by default, 100 at most |
| `GET /rides/mine` | `?when=upcoming\|past&page=&limit=` | The driver's own rides, each with all its `bookings` |
| `GET /rides/:id` | | One ride. Includes `bookings` only for its driver. A cancelled ride is visible only to its driver and its former passengers |
| `PUT /rides/:id/cancel` | `{ reason? }` | Closes every active booking, frees the seats, reopens matched posts, notifies the passengers |
| `POST /rides/:id/bookings` | `{ message? }` | The passenger asks for a seat: 201, `pending`. Refused for your own ride, a full or departed ride, a duplicate, while you drive that day and direction, or if you already have a seat for it |

### Bookings

| Method and path | Who | Body | Effect |
|---|---|---|---|
| `GET /bookings/mine` | Passenger | `?when=&page=&limit=` | The passenger's bookings, each with its `ride` |
| `PUT /bookings/:id/decision` | Driver | `{ action: "approve" \| "reject" }` | On a `pending` request. Approve takes a seat (409 "No seats are left on this ride." if it's full) |
| `PUT /bookings/:id/accept` | Passenger | | On an `invited` booking. Takes a seat like an approval |
| `PUT /bookings/:id/decline` | Passenger | | On an `invited` booking |
| `PUT /bookings/:id/withdraw` | Passenger, or driver | | Passenger: leaves a `pending` request or an `approved` seat (frees it). Driver: takes back an unanswered invitation |

**When a seat is approved** (by approve or accept), in the same transaction: the ride's `seatsTaken` goes up only if a seat is still free; the passenger's other `pending`/`invited` bookings for that day and direction close as `withdrawn` / `matched_elsewhere`; and their open post for that journey becomes `matched`.

### "I need a ride" posts

| Method and path | Who | Body or query | Notes |
|---|---|---|---|
| `POST /requests` | Student | `{ rideDate, direction, pickupPoint, earliestTime, latestTime, note?, repeatWeeklyUntil? }` | 201 `{ message, requests: [request] }`. 409 if you already posted, hold a seat, or drive on any of those dates and that direction |
| `GET /requests` | Driver browsing | `?date=&direction=&pickupPoint=&page=&limit=` | Other students' open posts that haven't passed, each with `myInvitation` (the viewer's own invitation, or null) |
| `GET /requests/mine` | Poster | `?when=&page=&limit=` | Your posts, each with the `invitations` drivers sent you |
| `PUT /requests/:id/cancel` | Poster | | Only an `open` post. Its unanswered invitations close as `declined` / `request_cancelled`. A `matched` post is refused: leave the ride instead |
| `POST /requests/:id/invitations` | Driver | `{ rideId, message? }` | `rideId` must be the driver's own open ride on the same day and direction, with a free seat. The pickup area may differ; the student decides. 201, `invited` |

### What a ride looks like

```json
{
  "_id": "…", "rideDate": "2026-12-20", "weekday": "Sunday", "direction": "to_campus",
  "pickupPoint": { "key": "rehab", "label": "Al Rehab" }, "departureTime": "07:45",
  "meetingNote": "Gate 6", "seatsTotal": 3, "seatsTaken": 1, "seatsRemaining": 2,
  "status": "open", "departed": false, "cancellationReason": null, "seriesId": null,
  "isMine": false,
  "driver": { "_id": "…", "fullName": "Dina Driver" },
  "myBooking": { "_id": "…", "status": "pending", "source": "passenger" }
}
```

`driver.email` is present only for the driver and for a passenger whose booking is `approved`. In a driver's `bookings`, `passenger.email` is present only on `approved` bookings. Posts carry `weekday`, `pickupPoint { key, label }` and `departed` the same way, and never show the poster's email.

## Notifications

Sent after each change is saved, as an in-app notification and an email. `relatedResource` is `carpool_ride` (with the ride id) or `carpool_request` (with the post id), so Member 8 can add links in `client/src/pages/notificationDestinations.js` once the screens exist.

| Type | To | When |
|---|---|---|
| `carpool_booking_requested` | Driver | A passenger asks for a seat |
| `carpool_booking_approved` | Passenger | The driver approves (includes the driver's email) |
| `carpool_booking_rejected` | Passenger | The driver rejects |
| `carpool_booking_withdrawn` | Driver | A passenger leaves or withdraws a request |
| `carpool_invitation` | Student | A driver invites them, answering their post |
| `carpool_invitation_accepted` | Driver | The student accepts (includes the student's email) |
| `carpool_invitation_declined` | Driver | The student declines, or cancels the post |
| `carpool_invitation_withdrawn` | Student | The driver takes back an invitation |
| `carpool_ride_cancelled` | Every passenger with an active booking | The driver cancels the ride |

## For Member 8

- **Matching against class times** can read a student's processed `StudentSchedule` for the ride's date (use `weekday`) and compare it with `departureTime` and the post windows. `GET /rides` and `GET /requests` already filter by date, direction and area; matching can sort or highlight the results, but the backend's rules stay the authority on who may book what.
- **Every action's popup** already has a name in `client/src/api/actionFeedback.js`.
- **Not in the backend** (add here first if needed): editing a ride after posting (cancel and post again), a driver removing an approved passenger, ratings, and expiring old posts. Departed journeys are simply read as `departed: true`; nothing is stored or cleaned up.
