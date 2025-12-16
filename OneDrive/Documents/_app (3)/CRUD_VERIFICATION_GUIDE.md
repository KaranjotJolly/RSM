# CRUD Functionality Verification Guide

## Purpose
This guide describes how CRUD operations SHOULD work in the restaurant shift management app. Use this to:
1. Understand the intended functionality
2. Check the current implementation in app.js and admin.html
3. Test if operations are working correctly
4. Identify gaps, bugs, or missing features

---

## How to Use This Guide

**For Claude Code:**

1. **Read this entire document** to understand expected functionality
2. **Examine the current codebase** (app.js, admin.html, section.html)
3. **Compare actual vs. expected** behavior
4. **Test each operation** if possible
5. **Report findings** in a structured format:
   - ✅ What's working correctly
   - ⚠️ What's partially working
   - ❌ What's missing or broken
   - 💡 Recommendations for fixes

---

## Expected CRUD Functionality

### 🟢 **C** = CREATE (Adding New Records)

#### Expected Behavior:

**For All Entities (Employees, Stores, Sections, Shifts):**

1. **User clicks "Add [Entity]" button**
   - Opens a modal or form
   - Shows empty form fields

2. **User fills required fields**
   - Validates required fields
   - Shows error if missing required data
   - Validates format (email, codes, times)

3. **User clicks "Create" button**
   - Disables button, shows loading state
   - Inserts new record with:
     - Auto-generated UUID
     - Current tenant_id
     - created_at timestamp
     - created_by user ID
   - If has audit_logs table: logs CREATE action
   - Shows success message
   - Closes modal
   - Refreshes list to show new record
   - Other users see new record via realtime

4. **Duplicate prevention**
   - Checks if code already exists (employee_code, store_code, etc.)
   - Shows error if duplicate found
   - Prevents creation

**Verification Checklist:**
```
□ Does "Add Employee" button exist in admin.html?
□ Does clicking it open a modal with empty form?
□ Are required fields marked with asterisks (*)?
□ Does validation prevent submission with missing fields?
□ Does validation check email format?
□ Does validation check for duplicate employee_code?
□ Does successful creation show success message?
□ Does the list refresh automatically after creation?
□ Is created_at timestamp set automatically?
□ Is created_by set to current user?
□ Does it work for stores, sections, and shifts too?
□ Is CREATE action logged to audit_logs (if table exists)?
```

**Common Issues to Check:**
- ❌ Button exists but onclick handler is missing
- ❌ Form validation is client-side only (no server check)
- ❌ Duplicate codes are not checked
- ❌ Success message doesn't appear
- ❌ List doesn't refresh after creation
- ❌ created_by field is NULL or missing

---

### 🟢 **R** = READ (Viewing Records)

#### Expected Behavior:

**For Employee List:**

1. **Page loads**
   - Queries employees table
   - Filters by tenant_id
   - Default: shows only status='active'
   - Orders by employee_code
   - Joins with stores and sections tables

2. **List displays**
   - Shows all columns: code, name, email, store, section, status
   - Each row has action buttons: Edit, Delete/Deactivate
   - Inactive employees are hidden by default

3. **"Show Inactive" checkbox**
   - Unchecked: shows only active employees
   - Checked: shows both active AND inactive
   - Inactive rows displayed with:
     - Gray background or dimmed text
     - "Inactive" badge
     - Shows deletion date
     - Different buttons: View, Restore

4. **Real-time updates**
   - When another user adds employee → appears in list
   - When another user edits employee → updates in list
   - When another user deletes employee → disappears from list
   - No page refresh needed

**Verification Checklist:**
```
□ Does employee list load on admin.html?
□ Does it filter by current tenant_id?
□ Does it show only active employees by default?
□ Does it join with stores and sections to show names?
□ Are columns properly displayed (code, name, email, store, section)?
□ Is there a "Show Inactive Employees" checkbox?
□ Does checking it show inactive employees?
□ Are inactive employees visually different (grayed out)?
□ Does each row have Edit and Delete buttons?
□ Do inactive rows show View and Restore buttons instead?
□ Does realtime work (test with two browser windows)?
□ Same verification for stores, sections, shifts lists?
```

**Common Issues to Check:**
- ❌ Shows all tenants' employees (not filtered)
- ❌ Shows inactive by default
- ❌ "Show Inactive" checkbox doesn't exist
- ❌ Inactive employees not styled differently
- ❌ Buttons missing or non-functional
- ❌ Realtime not set up or broken
- ❌ Queries don't join with related tables

---

### 🟢 **U** = UPDATE (Editing Records)

#### Expected Behavior:

**For Employee Edit:**

1. **User clicks "Edit" button on employee row**
   - Fetches current employee data
   - Opens modal with pre-filled form
   - Employee code is DISABLED (cannot change)
   - All other fields are editable

2. **User changes one or more fields**
   - Can change: name, email, store, section, status
   - Validation happens on blur or submit
   - Shows errors for invalid data

3. **User clicks "Save Changes"**
   - Disables button, shows "Saving..." text
   - Calculates which fields changed (old vs new)
   - If no changes: shows "No changes detected" message
   - If changes detected:
     - Updates SAME row in database (same ID!)
     - Only updates changed fields
     - Sets updated_at = NOW()
     - Sets updated_by = current user
     - If audit_logs exists: logs UPDATE with old→new values
   - Shows success message
   - Closes modal
   - Refreshes list
   - Other users see updated data via realtime

4. **Special validations**
   - Cannot change employee_code (immutable)
   - Cannot change email of section_master (breaks auth)
   - These fields should be disabled in edit form

5. **Database impact**
   - Updates happen IN-PLACE (same row, same UUID)
   - Foreign keys remain valid
   - Past shift_assignments still reference correct employee
   - Historical data preserved

**Verification Checklist:**
```
□ Does "Edit" button exist for each employee?
□ Does clicking it open a modal?
□ Is the form pre-filled with current data?
□ Is employee_code field disabled/readonly?
□ Can all other fields be edited?
□ Does validation work (required fields, email format)?
□ Does clicking "Save" show loading state?
□ If no changes made, does it say "No changes detected"?
□ If changes made, does it update the database?
□ Does it update the SAME row (not create new one)?
□ Does it set updated_at timestamp?
□ Does it set updated_by to current user?
□ Is UPDATE logged to audit_logs with only changed fields?
□ Does success message appear?
□ Does modal close?
□ Does list refresh showing new data?
□ Do other users see the update in realtime?
□ Does it work for stores, sections, shifts too?
□ Are past shift_assignments still valid after edit?
```

**Common Issues to Check:**
- ❌ Edit button doesn't exist
- ❌ Edit button exists but does nothing
- ❌ Modal doesn't open or is empty
- ❌ employee_code is editable (should be disabled!)
- ❌ Form not pre-filled with current data
- ❌ Validation missing or broken
- ❌ Updates all fields even if unchanged
- ❌ Creates new row instead of updating (wrong!)
- ❌ updated_at not set
- ❌ updated_by not set or NULL
- ❌ Audit log not created
- ❌ Audit log contains all 25 fields instead of just changed ones
- ❌ Success message doesn't show
- ❌ List doesn't refresh
- ❌ Realtime update doesn't work

---

### 🟢 **D** = DELETE (Soft Delete / Deactivating)

#### Expected Behavior:

**For Employee Delete:**

1. **User clicks "Deactivate" button**
   - Button shows "Deactivate" not "Delete" (soft delete terminology)
   - Immediately checks for blockers BEFORE showing dialog

2. **System checks dependencies**
   - Query 1: Count future shift assignments (work_date >= today)
   - Query 2: Check if employee is section_master
   - Determine appropriate action based on findings

3. **Scenario A: Has future shifts**
   - Shows warning dialog:
     ```
     ⚠️ Cannot Deactivate Employee
     
     [Name] has X future shift assignments.
     
     Options:
     - Remove shifts manually first, OR
     - Auto-remove all future shifts and deactivate
     
     Reason (optional): [text input]
     
     [Auto-Remove Shifts & Deactivate] [Cancel]
     ```
   - If user confirms auto-remove:
     - Deletes future shift_assignments
     - Then soft deletes employee
     - Both logged to audit

4. **Scenario B: Is section master**
   - Shows blocking dialog:
     ```
     ⚠️ Cannot Deactivate Section Master
     
     [Name] is Section Master for:
     - Kitchen
     - Bar
     
     Please remove section master assignment first.
     
     [OK]
     ```
   - No action taken, just informational

5. **Scenario C: No blockers**
   - Shows confirmation dialog:
     ```
     Deactivate Employee?
     
     Are you sure you want to deactivate [Name]?
     
     The employee will be marked inactive but all
     historical data will be preserved.
     
     Reason (optional): [text input]
     
     [Deactivate] [Cancel]
     ```

6. **User confirms deactivation**
   - Disables button, shows "Deactivating..."
   - Updates employee record (DOES NOT DELETE!):
     - status = 'inactive'
     - deleted_at = NOW()
     - deleted_by = current user
     - updated_at = NOW()
     - updated_by = current user
   - Logs DELETE action to audit_logs
   - Shows success message
   - Employee disappears from active list
   - Past shift_assignments preserved
   - Future shifts removed (if auto-remove chosen)
   - Other users see employee disappear via realtime

7. **After deactivation**
   - Employee still exists in database (soft delete!)
   - Can be seen with "Show Inactive" checkbox
   - Shows "Inactive" badge with deletion date
   - Shows "Restore" button instead of "Deactivate"

**CRITICAL: This is NOT hard delete!**
```sql
-- WRONG (hard delete):
DELETE FROM employees WHERE id = 'x';

-- CORRECT (soft delete):
UPDATE employees 
SET status = 'inactive', 
    deleted_at = NOW(), 
    deleted_by = 'user-id'
WHERE id = 'x';
```

**Verification Checklist:**
```
□ Does "Deactivate" button exist (not "Delete")?
□ Does clicking it check for blockers first?
□ If has future shifts, does it show warning with count?
□ Does warning offer "Auto-Remove Shifts & Deactivate"?
□ If section master, does it block with clear message?
□ If no blockers, does it show standard confirmation?
□ Does confirmation have optional reason input?
□ Does deactivation UPDATE the row (not DELETE)?
□ Does it set status = 'inactive'?
□ Does it set deleted_at timestamp?
□ Does it set deleted_by to current user?
□ Is DELETE action logged to audit_logs?
□ Does success message appear?
□ Does employee disappear from active list?
□ Does employee appear in "Show Inactive" view?
□ Are past shift_assignments still in database?
□ If auto-remove chosen, are future shifts deleted?
□ Does it work for stores, sections, shifts?
□ For store deletion, does it check for active sections?
□ For section deletion, does it check for active employees?
```

**Common Issues to Check:**
- ❌ Button says "Delete" instead of "Deactivate"
- ❌ Actually deletes from database (WRONG!)
- ❌ Doesn't check for blockers before showing dialog
- ❌ Lets user delete section master without warning
- ❌ Lets user delete employee with future shifts without handling
- ❌ No confirmation dialog
- ❌ No reason input option
- ❌ status not set to 'inactive'
- ❌ deleted_at not set
- ❌ deleted_by not set
- ❌ Audit log not created
- ❌ Employee completely gone (can't be restored)
- ❌ Past shift_assignments deleted (WRONG!)
- ❌ Other users don't see update

---

### 🟢 **RESTORE** (Reactivating Deleted Records)

#### Expected Behavior:

**For Employee Restore:**

1. **User checks "Show Inactive" checkbox**
   - List reloads showing active AND inactive
   - Inactive employees have:
     - Gray background
     - "Inactive" badge
     - Deletion date shown
     - "Restore" button instead of "Deactivate"

2. **User clicks "Restore" button**
   - Shows simple confirmation:
     ```
     Reactivate Employee?
     
     Restore [Name] to active status?
     
     [Reactivate] [Cancel]
     ```

3. **User confirms restore**
   - Updates employee record (reverse of soft delete):
     - status = 'active'
     - deleted_at = NULL
     - deleted_by = NULL
     - updated_at = NOW()
     - updated_by = current user
   - Logs RESTORE action to audit_logs
   - Shows success message
   - Employee reappears in active list
   - Can now be assigned to new shifts
   - Past shift history still intact

4. **Important notes**
   - Old deleted shifts are NOT restored
   - Only the employee status is restored
   - Can assign new future shifts going forward
   - All historical data remains preserved

**Verification Checklist:**
```
□ Does "Show Inactive" checkbox exist?
□ Does checking it show inactive employees?
□ Do inactive employees have gray background?
□ Do inactive employees show "Inactive" badge?
□ Is deletion date displayed?
□ Does "Restore" button exist for inactive employees?
□ Does clicking it show confirmation dialog?
□ Does confirming restore UPDATE the record?
□ Does it set status = 'active'?
□ Does it set deleted_at = NULL?
□ Does it set deleted_by = NULL?
□ Is RESTORE action logged to audit_logs?
□ Does success message appear?
□ Does employee reappear in active list?
□ Does inactive view update (employee no longer there)?
□ Can employee be assigned to new shifts?
□ Is past shift history still intact?
□ Does it work for stores, sections, shifts?
```

**Common Issues to Check:**
- ❌ No "Show Inactive" checkbox
- ❌ Inactive employees not shown or not styled differently
- ❌ No "Restore" button
- ❌ Restore button doesn't work
- ❌ No confirmation dialog
- ❌ Creates new record instead of updating (WRONG!)
- ❌ deleted_at not cleared (still set)
- ❌ Audit log not created
- ❌ Employee doesn't reappear
- ❌ Other users don't see update

---

## Audit Trail System (If Implemented)

### Expected audit_logs Table Schema:

```sql
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL,
  table_name TEXT NOT NULL,
  record_id UUID,
  action TEXT CHECK (action IN ('CREATE', 'UPDATE', 'DELETE', 'RESTORE')),
  old_values JSONB,
  new_values JSONB,
  changed_by UUID NOT NULL,
  changed_at TIMESTAMP NOT NULL DEFAULT NOW(),
  change_description TEXT,
  ip_address INET,
  user_agent TEXT
);
```

### Expected Behavior:

1. **Every CREATE logs**:
   - action = 'CREATE'
   - old_values = null
   - new_values = {all initial data}

2. **Every UPDATE logs**:
   - action = 'UPDATE'
   - old_values = {only changed fields with old values}
   - new_values = {only changed fields with new values}
   - NOT all 25 fields, just what changed!

3. **Every DELETE logs**:
   - action = 'DELETE'
   - old_values = {status: 'active', deleted_at: null}
   - new_values = {status: 'inactive', deleted_at: timestamp}

4. **Every RESTORE logs**:
   - action = 'RESTORE'
   - old_values = {status: 'inactive', deleted_at: timestamp}
   - new_values = {status: 'active', deleted_at: null}

**Verification Checklist:**
```
□ Does audit_logs table exist?
□ Does it have all required columns?
□ Is CREATE action logged on employee creation?
□ Is UPDATE action logged on employee edit?
□ Is DELETE action logged on employee deactivation?
□ Is RESTORE action logged on employee reactivation?
□ Does UPDATE log only changed fields (not all fields)?
□ Is changed_by always set to current user?
□ Is changed_at timestamp set automatically?
□ Can users view audit logs (admin interface)?
□ Can audit logs be filtered by table, action, date?
□ Does it work for all entities (employees, stores, sections, shifts)?
```

---

## Additional Features to Check

### 1. Real-Time Collaboration

**Expected:**
- Supabase realtime subscription active
- When User A creates employee → User B sees it instantly
- When User A edits employee → User B sees update instantly
- When User A deletes employee → User B sees it disappear instantly
- No page refresh needed

**Check:**
```
□ Is Supabase realtime configured in app.js?
□ Are there event listeners for INSERT?
□ Are there event listeners for UPDATE?
□ Are there event listeners for DELETE?
□ Test with two browsers: changes appear instantly?
```

### 2. Permission Checks

**Expected:**
- SUPERADMIN: Can do everything
- ADMIN: Can CRUD employees, stores, sections, shifts
- SECTION_MASTER: Cannot access admin dashboard (read-only or no access)

**Check:**
```
□ Is window.currentRole checked before operations?
□ Do backend functions verify permissions?
□ Is admin dashboard hidden for SECTION_MASTER?
□ Can SUPERADMIN create/delete other admins?
□ Can ADMIN only manage their tenant's data?
```

### 3. Form Validation

**Expected:**
- Required fields marked with asterisk (*)
- Client-side validation on submit
- Server-side validation in backend functions
- Clear error messages

**Check:**
```
□ Are required fields marked visually?
□ Does form prevent submission with empty required fields?
□ Is email format validated?
□ Are duplicate codes prevented?
□ Are error messages clear and helpful?
□ Does validation work on both create and edit?
```

### 4. Loading States

**Expected:**
- Buttons disabled during async operations
- Spinner or loading text shown
- Re-enabled after completion

**Check:**
```
□ Do buttons disable on click?
□ Is loading indicator shown?
□ Does button text change (e.g., "Saving...")?
□ Are buttons re-enabled after success/error?
```

### 5. Success/Error Messages

**Expected:**
- Toast notifications or alerts
- Success: "Employee created successfully"
- Error: Clear explanation of what went wrong

**Check:**
```
□ Are success messages shown?
□ Are error messages shown?
□ Are messages clear and actionable?
□ Do they auto-dismiss or require user action?
```

---

## Testing Scenarios

### Test Case 1: Create Employee
```
1. Login as ADMIN
2. Click "Add Employee"
3. Fill all required fields
4. Click "Create"
5. Verify: Success message appears
6. Verify: Employee appears in list
7. Verify: audit_logs has CREATE entry (if exists)
8. Open second browser as different admin
9. Verify: New employee appears there too (realtime)
```

### Test Case 2: Edit Employee
```
1. Click "Edit" on existing employee
2. Change name and email
3. Click "Save Changes"
4. Verify: Success message appears
5. Verify: List shows updated data
6. Verify: Same employee ID (check in database)
7. Verify: audit_logs has UPDATE with only name & email (if exists)
8. Verify: Past shift_assignments still reference this employee
9. Verify: updated_at and updated_by are set
```

### Test Case 3: Delete Employee (No Blockers)
```
1. Click "Deactivate" on employee with no future shifts
2. Verify: Confirmation dialog appears
3. Enter reason (optional)
4. Click "Deactivate"
5. Verify: Employee disappears from active list
6. Check "Show Inactive"
7. Verify: Employee appears as inactive with date
8. Verify: In database, status='inactive', deleted_at set
9. Verify: Past shifts still in shift_assignments table
10. Verify: audit_logs has DELETE entry (if exists)
```

### Test Case 4: Delete Employee (With Future Shifts)
```
1. Create shift assignments for future dates
2. Click "Deactivate" on that employee
3. Verify: Warning dialog shows future shift count
4. Click "Auto-Remove Shifts & Deactivate"
5. Verify: Future shifts deleted from shift_assignments
6. Verify: Employee deactivated
7. Verify: Past shifts still preserved
8. Verify: audit_logs has both DELETE entries (if exists)
```

### Test Case 5: Delete Employee (Section Master)
```
1. Assign employee as section master
2. Click "Deactivate" on that employee
3. Verify: Blocking dialog appears
4. Verify: Shows which sections they manage
5. Verify: Only "OK" button (no confirm action)
6. Click "OK"
7. Verify: Employee NOT deactivated
```

### Test Case 6: Restore Employee
```
1. With inactive employee showing (Show Inactive checked)
2. Click "Restore" button
3. Verify: Confirmation dialog appears
4. Click "Reactivate"
5. Verify: Employee returns to active list
6. Verify: No longer in inactive view
7. Verify: In database, status='active', deleted_at=NULL
8. Verify: audit_logs has RESTORE entry (if exists)
```

### Test Case 7: Immutable Fields
```
1. Click "Edit" on employee
2. Verify: employee_code field is disabled
3. Try to change it (shouldn't be possible)
4. Save changes
5. Verify: employee_code unchanged in database
```

### Test Case 8: Section Master Email Protection
```
1. Edit employee who is section master
2. Try to change email
3. Verify: Error message appears
4. Verify: Explains why (section master access tied to email)
5. Verify: Email not changed in database
```

---

## Report Format

**Please provide your findings in this format:**

### ✅ WORKING CORRECTLY

#### CREATE Operations
- [List what's working]

#### READ Operations
- [List what's working]

#### UPDATE Operations
- [List what's working]

#### DELETE Operations
- [List what's working]

#### RESTORE Operations
- [List what's working]

---

### ⚠️ PARTIALLY WORKING

#### [Operation Name]
- **Issue**: [What's partially working]
- **Expected**: [What should happen]
- **Actual**: [What actually happens]
- **Location**: [File and line number if possible]

---

### ❌ MISSING OR BROKEN

#### [Operation Name]
- **Issue**: [What's not working]
- **Expected**: [What should happen]
- **Actual**: [What actually happens or "Not implemented"]
- **Location**: [File or "Not found"]

---

### 💡 RECOMMENDATIONS

1. [Priority issue to fix]
2. [Next priority]
3. [Suggestions for improvements]

---

### 📊 SUMMARY

- **Total Features Expected**: [Number]
- **Working Correctly**: [Number] ([Percentage]%)
- **Partially Working**: [Number] ([Percentage]%)
- **Missing/Broken**: [Number] ([Percentage]%)
- **Overall Status**: [Ready for production / Needs work / Major issues]

---

## Files to Examine

1. **app.js** - Backend logic, API functions
2. **admin.html** - Admin dashboard UI
3. **section.html** - Section master interface
4. **Database schema** - Check if audit_logs table exists
5. **Supabase realtime setup** - Check event listeners

---

## Key Questions to Answer

1. ✅ or ❌ Can users create employees, stores, sections, shifts?
2. ✅ or ❌ Can users view lists of all entities?
3. ✅ or ❌ Does "Show Inactive" toggle work?
4. ✅ or ❌ Can users edit existing records?
5. ✅ or ❌ Does edit update in-place (same ID)?
6. ✅ or ❌ Can users deactivate (soft delete) records?
7. ✅ or ❌ Does deactivation check for blockers?
8. ✅ or ❌ Is it soft delete (not hard delete)?
9. ✅ or ❌ Can users restore deactivated records?
10. ✅ or ❌ Is audit trail implemented?
11. ✅ or ❌ Does realtime collaboration work?
12. ✅ or ❌ Are permissions enforced?
13. ✅ or ❌ Is form validation present?
14. ✅ or ❌ Are immutable fields protected?
15. ✅ or ❌ Are success/error messages shown?

---

## Expected vs Actual Comparison Template

| Feature | Expected | Found in Code? | Working? | Notes |
|---------|----------|----------------|----------|-------|
| CREATE Employee | ✅ | ? | ? | |
| READ Employees (active only) | ✅ | ? | ? | |
| Show Inactive Toggle | ✅ | ? | ? | |
| UPDATE Employee | ✅ | ? | ? | |
| Soft DELETE Employee | ✅ | ? | ? | |
| Check Future Shifts | ✅ | ? | ? | |
| Check Section Master | ✅ | ? | ? | |
| RESTORE Employee | ✅ | ? | ? | |
| Audit Logging | ✅ | ? | ? | |
| Realtime Updates | ✅ | ? | ? | |
| Permission Checks | ✅ | ? | ? | |
| Form Validation | ✅ | ? | ? | |
| Loading States | ✅ | ? | ? | |
| Success Messages | ✅ | ? | ? | |
| Immutable Fields | ✅ | ? | ? | |

---

This guide provides complete specifications for verifying CRUD implementation. Compare actual code against these expectations and report findings.
