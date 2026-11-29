# Family Tree App

Interactive family tree built with Next.js 14 (App Router), TypeScript, Tailwind CSS, d3-zoom and **Supabase**.
Sign in on your phone and your laptop with the same account and you see the same tree, kept in sync.

## Features
- Zoomable / pannable SVG tree (mouse wheel, drag, pinch, touch-drag, on-screen buttons)
- Generation-based layout; parent, spouse and child lines; expand/collapse branches
- Add / edit / delete members; link each member to as many people as you like
- Photo upload (JPG/PNG/WebP/GIF, up to 3 MB) stored in Supabase Storage
- Relation-coloured lines with a legend (see below)
- Search by name, filter by generation and living/deceased
- Relationship calculator (cousins, aunts/uncles, in-laws, great-grandparents...)
- Cloud sync across devices, JSON and GEDCOM import/export, PDF export
- Dark/light theme, family history notes

## Line colours
Tap a person (then close their card) and every line is coloured by how it connects to them. The legend at the
bottom right shows what each colour means and how many people are in each group. Use the X in the legend to clear it.

| Colour | Meaning |
|---|---|
| Green | Immediate family: parents, siblings, spouse, children |
| Orange | Close relatives: grandparents, grandchildren, uncles, aunts, nieces, nephews |
| Blue | 1st cousins |
| Purple | Distant relatives: 2nd cousins and beyond, great-grandparents |
| Pink, dashed | In-laws (related through marriage) |
| Grey | Not connected |

A line takes the colour of the more distant person at its ends. Colours are defined in `app/globals.css`
(`--rel-*`) and the rules are in `lib/relations.ts` if you want to change them.

## 1. Set up Supabase (about 5 minutes)
1. Create a free project at https://supabase.com.
2. Open **SQL Editor > New query**, paste the whole of `supabase/schema.sql`, press **Run**.
   This creates the `family_trees` table (with row level security so each user only sees their own tree),
   turns on Realtime, and creates a public `photos` bucket limited to 3 MB images.
3. **Authentication > Providers > Email**: keep **"Confirm email" ON**. Admin access is matched by the
   email address, so it must be verified; otherwise someone could sign up with another person's email
   and gain Admin rights. (Already have a project? Re-run the whole `supabase/schema.sql`; it is safe to repeat.)
4. **Project Settings > API**: copy the *Project URL* and the *anon public* key.

## 2. Run locally
```bash
cp .env.example .env.local      # then paste the two values
npm install
npm run dev                     # http://localhost:3000
```

## 3. Deploy to Vercel
1. Push the folder to GitHub and import it on vercel.com (Add New > Project).
2. Under **Settings > Environment Variables** add
   `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`, then **Deploy**.
3. In Supabase **Authentication > URL Configuration** set *Site URL* to your Vercel address
   (needed for confirmation emails if you keep them on).

## Roles
| Role | Who | Can do |
|---|---|---|
| **Creator** | The account that created the tree (the first member added) | Everything: add, edit, delete members, make/remove Admins, import, start fresh |
| **Admin** | A member the Creator promoted with **Make Admin** | Open the Creator's tree after logging in with their own email/password; add and edit members. Cannot delete members, change/remove the Creator, manage Admins, import or reset |
| **Member** | A node in the tree | Name, phone (required), email (optional) |

To make someone an Admin: add their email to the member, open the member and press **Make Admin**, then
tell them to sign up / log in with that same email. If someone belongs to several trees, a switcher appears
in the header. These rules are enforced in the database (see `supabase/schema.sql`), not just in the UI.
Trees made before roles existed show a banner asking which member is the Creator.

## View-only sharing and linked trees
- Every member you save **with an email** automatically gets the tree **view-only** (no setup needed).
  **Remove Admin** also keeps them as view-only. Only **Make Admin** gives edit rights.
- If two registered people each have the other (by email) in their own trees, opening the other's
  profile shows **View Their Family Tree**, which opens their separate tree read-only (also in the header switcher).
- Admins can never edit or delete the Creator's own profile (enforced in the database).

## Auto-fill by email
Typing an email in Add/Edit member (then leaving the field) pre-fills the empty fields (name, phone, WhatsApp,
marital status, education, job, country, city, blood group, photo) from a matching member of this tree, a
registered user's own profile, or a member of another tree you can open. Anything you already typed is kept.
Re-run `supabase/schema.sql` (it adds the `lookup_profile` function, which returns only those profile fields).

### Reciprocal links
If the person you add already has you in their own tree (and shared it with you, which happens automatically
for members with an email), the same relationship is added for you: they list you as Parent, so they are
saved as your Child; Spouse, Sibling, Grandparent, Uncle/Aunt, in-laws and so on work the same way. The
relationship engine then fills in indirect links (siblings, uncles, in-laws, cousins). If no link exists, or it
cannot be applied yet (for example a Grandparent link with no middle generation), the profile is still
pre-filled and you choose the relationship yourself. This runs when adding a member, not when editing.

## Search and filters
The **Filters** button next to the search bar adds Blood group, Marital status, Job, Education, Country and City.
All filters (and the name search, generation and living/deceased filters) combine, e.g. blood group + city.

## Activity history
The clock button in the header lists who added, edited, deleted or linked whom, with exact date and time.
It is stored inside the tree, newest first (last 500 entries).

## Password reset
"Forgot password?" on the sign-in form emails a reset link through Supabase Auth. In Supabase
**Authentication > URL Configuration**, add your site URL to *Redirect URLs* so the link returns to the app.

## Relationships
Choose a colour group (Immediate family, Close relatives, 1st cousins, Distant relatives, In-laws), then the
exact relationship. Only direct links (parent, child, spouse, sibling) are stored; everything else
(siblings from shared parents, in-laws, grandparents, uncles/aunts, cousins) is worked out automatically and
shown as a label on each card and in the line colours when you select a member.

## How sync works
- Your whole tree is one JSON row in `family_trees`. Edits are saved about 0.7 s after you stop typing.
- Other devices update through Supabase Realtime, and also re-check whenever the app comes back to the
  foreground or the network returns (phones put background connections to sleep).
- Ordering uses the server's `updated_at`, so a device with a wrong clock cannot cause lost edits.
- If two devices edit the same moment, the last save wins. If you go offline, the badge in the header turns
  red and edits keep retrying until they are saved.
- The anon key is meant to be public; the row level security policies are what protect the data.
- Only the light/dark preference and the login session are kept in the browser. Tree data is not.

## Existing data
If you used an earlier version that kept data in the browser, open it there, use **Backup > Export JSON**,
then sign in to this version and use **Backup > Import JSON**.
