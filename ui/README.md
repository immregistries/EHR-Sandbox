# EHR Sandbox UI (modernized)

Angular 19 + PrimeNG rewrite of `EHR-Sandbox-Ui`. The old app is untouched.

## Requirements

Node `v24.16.0` (see `.nvmrc`): `nvm use`.

## Commands

| Command           | Description                                              |
|-------------------|----------------------------------------------------------|
| `npm start`       | Dev server on :4200, proxying `/ehr` to `localhost:8080` |
| `npm run build`   | Production build                                         |
| `npm test`        | Unit tests, watch mode                                   |
| `npm run test:ci` | Single headless run with coverage + junit                |

## Architecture

### State — NgRx

`RefreshService` / `CurrentSelectedService` are gone. In their place:

- **The URL is the source of truth for context.** `/t/:tenantId/f/:facilityId/...`
  Router params are read through `core/store/router.selectors.ts`, so
  `selectCurrentTenant` and `selectCurrentFacility` derive from the route — no
  separate "current selection" subject to keep in sync.
  `paramsInheritanceStrategy: 'always'` makes those params visible at any depth.
- **`Refresh` actions** replace the `doRefresh()` broadcast. Each slice's
  `refresh$` effect re-reads using the ids currently in the URL.
- **`ContextEffects`** replaces the cross-service subscriptions (e.g. changing
  facility used to reset the selected patient from inside `PatientService`).
- **`CallState`** (`core/store/call-state.ts`) gives every slice uniform
  loading/error handling.
- **Authentication is token-based.** `POST /auth` returns a JWT, which
  `TokenStorageService` keeps in `localStorage` so a login survives closing
  the browser; `authInterceptor` sends it as `Authorization: Bearer …` on
  every request. No cookies are involved, so requests are not sent
  `withCredentials`. Storing the token in `localStorage` makes it readable by
  any script on this origin — a deliberate tradeoff for persistence. Sign-out
  removes only the auth keys, since the colour scheme shares that storage.
- **`GET /auth/user` answers in plain text.** It returns a bare username
  (not JSON) and `204 No Content` when the token is not accepted. Requesting
  it as JSON makes Angular throw on the raw string, which looks exactly like
  a rejected token — so it is read with `responseType: 'text'`, and an empty
  body is treated as "not authenticated".
- **Session restore across reloads.** The stored token *is* the session:
  `restoreSession` skips the HTTP call entirely when there is no token, and
  clears a token the API rejects. On a refresh the store starts empty while
  the validating call is in flight, so `authGuard` waits for
  `selectSessionStatus().resolved` instead of reading `authenticated`
  immediately — otherwise a signed-in user is bounced to the login page. The
  guard starts a probe only when the session is **unknown**; re-probing an
  established one would undo a fresh login. `exhaustMap` in the effect drops
  the duplicate the app shell sends, so only one call runs.
- **Code maps** load once per session (on login or session restore) into the
  `codeMaps` slice. Views read them through factory selectors —
  `selectCodeSet(label)`, `selectCode(label, value)`,
  `selectCodeSetOptions(label)` — which already hide deprecated codes unless
  the tenant flavor asks for them.

### Services

API services are **stateless**: tenant/facility ids are always explicit
arguments, never read from another service. This is what made the old
`quickRead*` variants necessary; they are no longer needed.

### Theming

- PrimeNG palette: `src/app/styles/theme-preset.ts` (Aura preset).
- Project tokens: `src/styles/_theme.scss`, as CSS custom properties defined
  for `:root` and `:root.app-dark`.
- `ThemeService` toggles `.app-dark` on `<html>` and supports a `system` mode.
- Scheme-independent tokens (spacing, radius, type) live in `_variables.scss`.

## Forms

`shared/forms` is a generic, config-driven form engine reused by every entity
form (patient today; vaccination, facility and clinician next).

A form is declared as data — `FormCard[]`, each card holding `FormField`s that
name an attribute, its `FormType`, validators and its `hl7Location`. See
`features/patient/patient-form/patient-form.config.ts`.

| Piece                      | Role                                                                                       |
|----------------------------|--------------------------------------------------------------------------------------------|
| `form-config.ts`           | `FormType`, `FormField`, `FormCard`, HL7 location helpers                                  |
| `form-engine.service.ts`   | Builds a typed `FormGroup` from config; `reset()`, `toEntity()`, and required-rule lifting |
| `form-field.component.ts`  | Renders one field — the `FormType` switch                                                  |
| `form-list.component.ts`   | A repeating field, one nested card per entry                                               |
| `form-card.component.ts`   | One section                                                                                |
| `entity-form.component.ts` | Shell: cards, JSON tab, lift toggle, random fill                                           |

Carried over from the previous UI:

- **Required fields and custom validators**, declared per field.
- **Lifting required rules** — the old "Form with Requirements lifted" tab is
  now a toggle in the form header, so incomplete data can still be submitted
  to test how the registry responds. Validators are re-applied in place, so
  values already entered survive the switch and custom validators are kept.
- **Registry feedback as inline warnings** — `form-warnings.ts` matches
  `Feedback.hl7Locations` to the `hl7Location` of each field, including the
  right entry of a repeating field (HL7 repetitions are 1-based).
  `unmatchedWarnings()` returns feedback that matched nothing, so it is never
  silently dropped.
- **Comparison hints** — "Previously: x" against another record.
- **JSON tab** and **Fill random**.

### Tables

`shared/components/data-table` owns the scaffolding every list shares:
toolbar, search, sorting, paginator, loading and empty states, and optional
row expansion. A page declares its columns as data and supplies a `#cell`
template only where a plain value will not do, plus `#expansion` when rows
expand:

```html
<app-data-table [rows]="rows()" [columns]="columns" [searchFields]="['name']"
                (rowSelect)="open($event)">
  <ng-container toolbar>…</ng-container>
  <ng-template #cell let-row let-column="column">…</ng-template>
</app-data-table>
```

Rows are **flattened view rows** extending `DataRow`, so sorting and
filtering operate on the values actually displayed. A column holding a list
(tenant flavors) sets `noSort`.

### Layout

Within a card, runs of scalar fields share a responsive grid while each
repeating field claims a **full row of its own**; its entries then run
horizontally in a scrolling track, so a patient with many identifiers does
not stretch the form downwards. Cards that contain a repeating field span the
full width of the form (`card--wide`) to give that track room.

### Code sources

A `FormType.code` field reads its options either from the codemaps
(`codeMapLabel`) or from a bundled FHIR CodeSystem (`codeSystem`). Identifier
types (HL7 table 0203) and clinician qualifications (table 0360) are
published as code systems, not codemap entries — binding them to a
`codeMapLabel` yields an empty dropdown.

### Form dialog layout

A form wraps its content in `.form-dialog-body`, which scrolls, and places
`app-form-footer` outside it so the save actions stay visible however long
the form is. The footer also carries the form-wide options (lift required
rules, fill random); a form opts out of either with `allowLift` /
`allowRandom`.

**No `::ng-deep`.** Styles that must reach inside a PrimeNG template, or a
class projected into one, live in the `app` layer of `src/styles.scss` and
are scoped by the host element (`app-form-field p-select { … }`). Component
stylesheets only style their own markup.

### Nested values

A card can declare `path` so all its fields read and write under one nested
object — the vaccination form uses `path: 'vaccine'`, since most of a
`VaccinationEvent`'s fields live on its `vaccine`. Individual fields can do
the same with their own `path` (next of kin). Shared sub-field groups for
addresses, phones and identifiers live in `shared/forms/common-fields.ts`,
so patient and clinician forms stay in step.

### Remote registry failures

A 401 from a `/registry/{id}/$auth`, `$connectivity`, `metadata` or
`fhir-client` call means the **remote IIS** rejected its configured
credentials — not that this app's session ended. `authInterceptor` excludes
those paths from `sessionExpired` (otherwise a failed connection check logs
the user out), and `errorInterceptor` suppresses the toast for them, since
the settings page reports the outcome inline.

### Entity references

A `FormType.clinician` field holds the **whole entity**, not an id. The API
returns clinicians expanded and expects one back: an `{id}`-only stub is an
unresolvable detached entity that fails to save, and the backend decides
"existing" versus "create this one" by whether `id` is set. The select
therefore compares options with `dataKey="id"`, and the engine strips the
UI-only `label` an option carries before saving.

### Tenant flavors

The backend encodes flavors in the tenant name, so a tenant called
"SINGLENAME Hospital" has the SINGLENAME flavor active. Fields declare their
own adjustments, so adding a flavor is a config change:

```ts
flavors: {SINGLENAME: {singleEntry: true, omitItemFields: ['nameType']}}
```

`form-flavors.ts` resolves the active keys from the tenant name and returns an
adapted config; an override can collapse a list to a single entry
(`singleEntry`), drop sub-fields (`omitItemFields`), hide a field (`omit`) or
change whether it is required. A single-entry list still holds an array, so
the API contract does not change.

Two details worth knowing when extending this:

- A `FormControl` is not a signal, so `computed()` over `touched` or validator
  state never recomputes. `form-field.component.ts` subscribes to
  `control.events` and bumps a counter signal the computeds depend on.
- Fields whose value is nested in the model (next of kin) declare a dotted
  `path`; the engine reads and writes through it.
- `store.selectSignal` must be called in an injection context, never inside a
  `computed` — each recomputation would otherwise open a new subscription.
- A `computed` returning a mutated-in-place array (such as
  `FormArray.controls`) needs `{equal: () => false}`, or Angular's identity
  check sees no change and the view never re-renders.
- Angular Forms objects are not signals, so anything derived from one
  (`getRawValue()`, `touched`, `controls`) must depend on a counter signal
  fed from the form's own events. `form-field`, `form-list` and the JSON tab
  in `entity-form` each do this; without it the view silently shows stale
  data.
- Repopulating a form pushes entries with `emitEvent: false` and then emits
  once, so views bound to a list update exactly one time.

Form validation is covered at three levels: `form-engine.service.spec.ts`
(validators built and lifted correctly), `form-field.component.spec.ts`
(errors, required markers and hints actually *render* — control state alone
can be right while the DOM is stale) and `patient-form.component.spec.ts`
(submission is blocked, feedback is attached, "Fill random" replaces every
section including repeating ones).

## Testing

Karma + Jasmine. Specs run in **random order** and a spec with no
expectations **fails** — both are deliberate, to catch order-dependent and
vacuous tests before CI does.

Harnesses live in `src/testing` (import from `src/testing`):

| Helper                 | Use                                                                                                                                                                     |
|------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `fixtures.ts`          | `aPatient()`, `aFacility()`, `aTenant()`, … — complete objects taking a partial override. `resetFixtureIds()` when asserting on generated ids.                          |
| `store.harness.ts`     | `appStateFactory()` builds a full typed `AppState` (override one slice, cross-slice selectors still work); `provideTestStore()`, `setSelector()`, `recordDispatches()`. |
| `effects.harness.ts`   | `createEffectsHarness(Effects, { actions, providers, state })` plus `expectEmission` / `expectEmissions` / `expectNoEmission`.                                          |
| `http.harness.ts`      | `createHttpHarness(Service)` with `expectOne(method, url)`; the API root is stubbed to `/ehr` so specs assert full urls.                                                |
| `component.harness.ts` | `renderComponent(Cmp, { state, route, inputs })` with MockStore, PrimeNG, noop animations, router stub, and `query` / `text` / `click`.                                 |

Exemplars to pattern new tests on:

- reducer — `core/store/patient/patient.reducer.spec.ts`
- selector — `core/store/code-maps/code-maps.selectors.spec.ts`
- effect — `core/store/facility/facility.effects.spec.ts`
- API service — `core/services/patient.service.spec.ts`
- component — `features/auth/login/login.component.spec.ts`

Two gotchas the harness already handles, worth knowing:

- `overrideSelector` mutates a module-level singleton, so an override leaks
  across specs. `store.harness.ts` registers a global `resetSelectors()`
  cleanup; use `setSelector()` and set a selector explicitly when a spec
  depends on its *absence*.
- Route context in specs comes from `state: { route: { tenantId, facilityId } }`,
  which builds the router slice the real router selectors read.

Coverage thresholds in `karma.conf.js` are a **ratchet** — currently at the
floor the exemplars reach (45/30/25/45). Raise them as suites land; target is
80/70/80/80.

## Layout

`shared/layout` holds the app shell: `MainLayoutComponent` (sidebar + topbar +
outlet), a collapsible `SidebarComponent`, and a `TopbarComponent` carrying a
context breadcrumb, refresh, theme toggle and logout.

There are **no tenant/facility dropdowns**. Context is selected by navigating
to the tenant and facility list pages, and is read back from the url — so it
survives reloads, deep links and the browser's back button, and two tabs can
sit in different tenants. The topbar breadcrumb (Tenants › tenant › facility)
shows the current context and links back to each selection page.

Context-free pages (Home, Tenants) are mounted three times in `app.routes.ts`
— at the root, under `/t/:tenantId`, and under `/t/:tenantId/f/:facilityId`.
The sidebar links them with the deepest prefix currently selected, so moving
to Home from a dashboard gives `/t/1/f/5/home` and returning to the dashboard
is still one click. Items marked `tenantScopable` in `sidebar/nav-items.ts`
opt into this.

Sidebar sections are scoped (`global` / `tenant` / `facility`) and appear as
the url provides the ids they need; not-yet-built destinations are marked
`pending` and render a "soon" badge.

Selecting a patient on the dashboard likewise navigates to
`…/dashboard/patients/:patientId`, so a dashboard view is shareable as a link.

### Row actions

`shared/components/record-tools` is the translation of the old
`patient-tools` / `vaccination-tools` components. The tool sets are declared
as data (`PATIENT_TOOLS`, `VACCINATION_TOOLS`) and rendered in a table's
expanded row; the component emits a `RecordToolAction` and the host decides
what to do. Actions whose dialog has not been migrated are flagged `pending`
and raise an explicit "not available yet" toast rather than doing nothing.

Both tables flatten their data into view rows (`PatientRow`,
`VaccinationRow`) before handing it to `p-table`. Every column is therefore
sortable on exactly the value it displays — `names` is an array whose
preferred ('L') entry is not necessarily first, so sorting the nested model
would disagree with the rendering.

Date-only values from the API (`YYYY-MM-DD`) go through
`shared/util/date.ts#parseApiDate`: `new Date('1985-12-09')` is UTC midnight,
which renders as the previous day anywhere west of UTC. The form engine
applies the same conversion when building or resetting a `FormType.date`
control — `p-datepicker` renders nothing for a string, so an un-coerced date
leaves the input visibly blank while the control holds a value.

Working today: create/populate toolbars, search, sorting on all columns, row
expansion, and patient selection. Populate calls the real endpoints
(`/facilities/{id}/$populate`, `/patients/{id}/$populate`) and is offered only
while the target is empty, matching the old UI.

## Status

Models, services, stores, routing, theming and auth are in place, along with
the layout shell, login page, home page and facility dashboard (patients +
immunizations live with their full action toolbars; data-quality and
recommendation panels are framed placeholders). Tenant, facility and patient
list pages are still placeholders, and the dialogs behind the row tools
(forms, HL7v2/FHIR messaging, local copy, remote history, JSON viewer) are
not built yet.
