# Upgrade progress  (reply "continue" to resume at the first unchecked item)

## 1. Extended profile fields
- [x] types + treeUtils (GEDCOM skipped; JSON export keeps all) (whatsapp, maritalStatus, education, occupation, country, city, bloodGroup)
- [x] MemberFormDialog / EditMemberForm fields
- [x] PersonDetailDialog + MemberCard display

## 2. Creator protection + view-only sharing + cross-tree
- [x] schema.sql (39 DB checks pass): role column, viewer RLS, owner_email, creator-node guard
- [x] useTreeAccess / useAdmins (viewer role, auto-share to members with email)
- [x] FamilyApp: viewer read-only, hide edit on Creator node for Admins
- [x] "View Their Family Tree" button

## 3. Activity history
- [x] lib/activity.ts + logging in FamilyApp
- [x] ActivityBoard dialog + header button

## 4. Auth + UI polish
- [x] Password eye toggle
- [x] Forgot password + reset form
- [x] Modern UI pass (globals.css, header, cards, auth page)
- [x] README + tsc + build + browser test + zip

---
# Round 3
## 3.1 Auto-fetch profile by email
- [x] schema.sql: lookup_profile() RPC (+ owner_email backfill)
- [x] lib/profileLookup.ts
- [x] MemberFormDialog: fetch on email blur + prefill (add & edit)
- [x] FamilyApp wiring
## 3.2 Multi-criteria search/filter
- [x] SearchBar: attribute filters (blood group, marital, job, education, country, city) combinable
- [x] FamilyApp/FamilyTree wiring + test
## 3.3 Desktop cross-tree bug
- [x] Reproduce at 1280/1440/1920 + stale-options case
- [x] Fix + test
- [x] README, tsc, build, zip

---
# Round 4: reciprocal relationship auto-mapping
- [x] lib/reciprocal.ts (10 unit checks) (find link in the other user's tree -> relation row for my tree)
- [x] profileLookup returns suggested relation
- [x] MemberFormDialog applies the suggested relation row (+ note), fallback unchanged
- [x] Test (parent/child, spouse, sibling, grandparent, uncle, in-law, no link) + engine updates indirect links
- [x] README, tsc, build, zip
