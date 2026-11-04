# Lists and details

**Status: implemented.** Copy these working files when building a searchable list or a record page.

| Need | Copy from |
|---|---|
| Search, filters and results table | [StudentListPage.jsx](../../client/src/pages/students/StudentListPage.jsx) |
| Search and filter behavior | [useListQuery.js](../../client/src/hooks/useListQuery.js) |
| Toolbar layout | [ListToolbar.jsx](../../client/src/components/patterns/ListToolbar.jsx) |
| Record page with sections | [StudentWorkspace.jsx](../../client/src/pages/students/StudentWorkspace.jsx) |
| A short action inside a record | `GroupAssignmentCard` in [StudentOverviewSection.jsx](../../client/src/pages/students/StudentOverviewSection.jsx) |
| A dashboard row that opens a filtered list | [CoordinatorDashboard.jsx](../../client/src/pages/CoordinatorDashboard.jsx) |

## A list

```jsx
const query = useListQuery({
    filterKeys: ["major", "status"],
    load: async (params, signal) => (await axiosClient.get("/things", { params, signal })).data.things,
});

<ListToolbar query={query} searchLabel="Search things" resultLabel={`${query.rows?.length ?? 0} things`}>
    <FilterSelect label="Major" value={query.filters.major} onChange={(value) => query.setFilter("major", value)}>
        <option value="">All majors</option>
    </FilterSelect>
</ListToolbar>
```

Pass `signal` to the request, so a newer search cancels an older one.

| `useListQuery` returns | Use |
|---|---|
| `rows` | `null` until the first successful load |
| `initialLoading` | Show `LoadingState` |
| `refreshing` | Rows stay visible; show "Updating..." |
| `error` | With `rows`: `Alert` saying results may be out of date. Without `rows`: `ErrorState` |
| `retry` | Pass to "Try again" |
| `activeCount` | More than 0 means "No results match", otherwise "None exist yet" |
| `search` | The current query string; add it to links into details |

What the hook guarantees: text applies 300ms after typing stops; selects apply immediately; Enter applies at once with no duplicate request; a filter changed during the pause sends one combined request; an out-of-date response can't replace a newer one; the query lives in the URL.

Filters run on the server, so results cover all records rather than a loaded page. The list APIs have no pagination today. If one is added, reset to the first page when `search` changes.

Fetch filter choices once from the unfiltered list, as `StudentListPage` does, so the choices don't shrink as the results narrow.

## Details

- Use a route for each section (`/staff/students/:studentId/schedule`), so links, refresh and Back all work.
- The record page loads the record once and passes it to sections through `Outlet` context, along with `reload`.
- Keep `search` in the back link and tab links, so returning restores the list.
- A 404 shows `ErrorState` without retry. Other failures offer retry. Both keep the back link visible.
- Hide a tab that doesn't apply to the record, and also handle its direct address with an `EmptyState` that says why.

## Role differences

Role-specific API paths belong in one helper (`getStudentArea`). Show actions by role for clarity, but the backend still decides: for example, only administrators see "Deactivate account", and the API enforces it too.

## Already migrated

Students, schedule groups, course catalogue, course offerings, manage advisors and assign advisors all use `useListQuery` and `ListToolbar`. Academic terms has no search, because a university only adds a few terms a year.
