# Quick Reference Guide - Common Tasks

## 🎯 For Restaurant Owners (SUPERADMIN/ADMIN)

### 1. Adding a New Restaurant Location

**Page:** admin.html → Stores Tab

```
1. Click "Stores" tab
2. Fill in store form:
   - Store Code: Unique identifier (e.g., "BTS-DLF")
   - Store Name: Full name (e.g., "Back to Source - DLF Phase 1")
   - Store Address: Complete address
   - Status: ✓ Active
3. Click "Create Store"
4. ✅ Store appears in the list immediately
```

**Real-time Effect:**
- Dropdowns across the app update automatically
- Section masters see new store in their lists

---

### 2. Setting Up Departments in a Store

**Page:** admin.html → Sections Tab

```
1. Click "Sections" tab
2. Fill in section form:
   - Store: Select from dropdown (e.g., "BTS-DLF")
   - Section Code: Unique ID (e.g., "DLF-KITCHEN")
   - Section Name: Display name (e.g., "Kitchen")
   - Status: ✓ Active
3. Click "Create Section"
4. ✅ Section created
```

**Common Sections:**
- Kitchen
- Front Counter / Reception
- Bar / Beverage Station
- Housekeeping
- Delivery Management

---

### 3. Onboarding a New Employee

**Page:** admin.html → Employees Tab

```
1. Click "Employees" tab
2. Fill in employee form:
   - Employee Code: Unique ID (e.g., "EMP045")
   - Full Name: "Anjali Verma"
   - Email: "anjali@yourbusiness.com"
   - Store: Select location
   - Section: Select department
   - Status: ✓ Active
3. Click "Create Employee"
4. ✅ Employee added to system
```

**What the employee can do:**
- Their name appears in shift planning grids
- If assigned as section master, they can plan shifts
- Tracked in monthly reports

---

### 4. Promoting Someone to Section In-Charge

**Page:** admin.html → Section Masters Tab

```
1. Click "Section Masters" tab
2. Select assignment:
   - Section: "Kitchen (DLF-KITCHEN)"
   - Employee: "Anjali Verma (EMP045)"
3. Click "Assign Section Master"
4. ✅ Anjali can now login and manage Kitchen shifts
```

**What happens:**
- Entry created in section_masters table
- Employee gains SECTION_MASTER role for that section
- They get access to section.html for their section
- Can plan weekly/monthly shifts for their team

---

### 5. Creating Shift Templates

**Page:** admin.html → Shifts Tab

```
1. Click "Shifts" tab
2. Fill in shift form:
   - Section: "Kitchen (DLF-KITCHEN)"
   - Shift Code: "KITCHEN-MORNING"
   - Shift Name: "Morning Shift"
   - Category: "REGULAR" (or NIGHT, WEEKEND, etc.)
   - From Time: "06:00"
   - To Time: "14:00"
   - Status: ✓ Active
3. Click "Create Shift"
4. ✅ Shift template ready for use
```

**Common Shift Patterns:**

**Restaurant/Cafe:**
- Morning: 06:00-14:00
- Afternoon: 14:00-22:00
- Night Prep: 22:00-02:00

**24/7 Operations:**
- Day: 06:00-14:00
- Evening: 14:00-22:00
- Night: 22:00-06:00

**Split Shifts:**
- Breakfast: 06:00-11:00
- Lunch: 11:00-16:00
- Dinner: 16:00-22:00

---

### 6. Adding Another Admin User

**Page:** admin.html → Admin Users Tab

**Note:** Only SUPERADMIN can do this!

```
1. Click "Admin Users" tab
2. Fill in admin form:
   - Email: "manager@yourbusiness.com"
   - Full Name: "Rohit Sharma"
   - Role: "ADMIN" (or "SUPERADMIN" for full access)
3. Click "Create Admin User"
4. ⚠️ System generates temporary password
5. ✅ Copy and securely share credentials
6. Ask them to change password on first login
```

**Roles:**
- **SUPERADMIN**: Can create other admins, full access
- **ADMIN**: Full access to manage stores/sections/employees

---

## 👔 For Section Managers (SECTION_MASTER)

### 7. Planning Weekly Shifts

**Page:** section.html → Shift Management Tab

```
1. Login with your credentials
2. Select your section from dropdown
   (You only see sections you manage)
3. Select week: "Nov 18 - Nov 24, 2025"
4. Grid appears with your team members (rows) and days (columns)
```

**Planning the Week:**

```
For each employee × day:
1. Click the cell
2. Select shift from dropdown:
   - Morning Shift (06:00-14:00)
   - Evening Shift (14:00-22:00)
   - Night Shift (22:00-02:00)
   - [Leave blank for OFF day]
3. Repeat for all assignments
4. Click "Save Shifts"
5. ✅ Week saved to database
```

**Tips:**
- Leave cells empty for days off
- Ensure adequate coverage for busy periods
- Consider employee preferences and availability
- Balance workload across the team

---

### 8. Viewing Monthly Coverage

**Page:** section.html → Scroll to Monthly View

```
After planning weekly shifts:
1. Scroll down to "Saved Shifts — Monthly" section
2. See calendar view of entire month
3. Check coverage for each day
4. Identify gaps or over-staffing
```

**Monthly View Shows:**
- Each date in the month
- All employees assigned that day
- Which shifts are covered
- Easy to spot missing coverage

---

### 9. Modifying Existing Shifts

**Page:** section.html

```
1. Select the week you want to modify
2. Grid loads with existing assignments
3. Click on any cell to change assignment
4. Change shift or leave blank to remove
5. Click "Save Shifts"
6. ✅ Updates saved (replaces old assignment)
```

**Important:** System uses UPSERT:
- If assignment exists → Updates it
- If new → Creates it
- One shift per employee per day (last change wins)

---

### 10. Handling Last-Minute Changes

**Scenario:** Employee calls in sick

```
1. Go to section.html
2. Select current week
3. Find employee × today's date
4. Clear the shift assignment
5. Assign another employee to cover
6. Click "Save Shifts"
7. ✅ Change reflected immediately
```

**Real-time Sync:**
- If admin or another manager is viewing
- Their screen updates automatically
- No refresh needed!

---

## 🔧 Common Troubleshooting

### Issue: "Can't see my section in dropdown"

**For Section Masters:**
```
Checklist:
□ Are you assigned as section master?
  → Check with admin
□ Is the section active?
  → Check with admin
□ Did you log out and back in?
  → Try refreshing session
```

**Solution:** Admin needs to assign you in Section Masters tab

---

### Issue: "Employee not showing in shift planning grid"

**Checklist:**
```
□ Is employee in the correct section?
  → Check admin.html → Employees tab
□ Is employee status "Active"?
  → Inactive employees don't appear
□ Did you select the right section?
  → Double-check section dropdown
```

**Solution:** Admin updates employee's section assignment

---

### Issue: "Shift template missing from dropdown"

**Checklist:**
```
□ Is shift created for this section?
  → Check admin.html → Shifts tab
□ Is shift active?
  → Inactive shifts don't appear
□ Did admin just create it?
  → Wait 2-3 seconds for real-time sync
```

**Solution:** Admin creates shift template for section

---

### Issue: "Save button not working"

**Possible Causes:**
```
1. No changes made → Nothing to save
2. Network error → Check internet connection
3. Session expired → Logout and login again
4. Permission denied → Contact admin
```

**Quick Fix:**
```
1. Open browser console (F12)
2. Look for error messages
3. Try logout → login
4. If persists, contact support
```

---

## 💡 Best Practices

### For Admins

**Organization Setup:**
```
✓ Use clear, consistent naming:
  - Store Codes: Location-based (SCO, DLF, PHC)
  - Section Codes: Store-Section (SCO-KITCHEN)
  - Employee Codes: Sequential (EMP001, EMP002)

✓ Set up hierarchy properly:
  1. Stores first
  2. Then sections
  3. Then employees
  4. Then shifts
  5. Finally section masters

✓ Keep everything active:
  - Don't delete, deactivate instead
  - Maintains historical data
  - Can reactivate if needed
```

**Employee Management:**
```
✓ Collect email addresses
  - Required for section masters
  - Enables notifications (future)
  - Professional communication

✓ Assign to correct section
  - Employees appear in right grids
  - Section masters see their team
  - Easier shift planning

✓ Update when employees move
  - Change section assignment
  - Update section master if needed
  - Don't create duplicate entries
```

---

### For Section Masters

**Shift Planning:**
```
✓ Plan ahead:
  - Plan at least one week in advance
  - Consider employee requests
  - Account for known leaves
  - Check holiday schedules

✓ Ensure coverage:
  - Morning shifts: Prep work
  - Peak hours: Full staffing
  - Closing: Cleanup crew
  - Holidays: Special arrangements

✓ Be fair:
  - Rotate weekend shifts
  - Balance day/night shifts
  - Consider employee preferences
  - Track total hours worked

✓ Communicate:
  - Share schedule with team
  - Update for changes
  - Give advance notice
  - Document swap requests
```

**Using the System:**
```
✓ Save frequently:
  - Don't lose work
  - Saves draft as you go
  - Can modify anytime

✓ Check monthly view:
  - Spot patterns
  - Identify gaps
  - Plan better
  - Forecast needs

✓ Review before finalizing:
  - Double-check all days
  - Ensure no gaps
  - Verify employee names
  - Confirm shift times
```

---

## 📞 Getting Help

**Technical Issues:**
```
Email: payroll.infinitysolutions@gmail.com
Include:
- Your email/account
- Restaurant name
- What you were trying to do
- Error message (if any)
- Screenshot (if possible)
```

**Feature Requests:**
```
Same email: payroll.infinitysolutions@gmail.com
Describe:
- What feature you need
- Why it would help
- How you'd use it
- How many locations/employees
```

**Training & Onboarding:**
```
Contact your account manager
or email support for:
- One-on-one training
- Team training sessions
- Video tutorials
- Documentation
```

---

## 🔐 Security Reminders

**Passwords:**
```
✓ Change temporary password immediately
✓ Use strong, unique passwords
✓ Don't share credentials
✓ Logout when done (shared computers)
```

**Access Control:**
```
✓ Only create admins you trust
✓ Assign section masters carefully
✓ Review access periodically
✓ Deactivate ex-employees promptly
```

**Data Privacy:**
```
✓ Employee data is sensitive
✓ Don't share outside organization
✓ Use system audit features
✓ Report suspicious activity
```

---

## 📈 Growing Your Usage

**Scaling Up:**

**From 1 to 5 Locations:**
```
1. Add new stores in Stores tab
2. Clone sections from existing stores
3. Set up shifts (copy templates)
4. Add employees for new locations
5. Assign local section masters
```

**From Basic to Pro Plan:**
```
Contact: payroll.infinitysolutions@gmail.com

Pro Plan Benefits:
✓ Unlimited employees
✓ Shift swap approvals
✓ GPS attendance
✓ Advanced reporting
✓ API access (future)
```

**Adding Features:**
```
Future releases:
- Mobile app for employees
- Push notifications
- Leave management
- Attendance tracking
- Payroll integration
- Analytics dashboard
```

---

## ✅ Quick Checklist - Daily/Weekly Tasks

**Daily (Section Masters):**
```
□ Check today's shifts
□ Verify all positions covered
□ Handle any last-minute changes
□ Confirm employee attendance
```

**Weekly (Section Masters):**
```
□ Plan next week's shifts
□ Account for upcoming leaves
□ Balance hours across team
□ Review monthly coverage
□ Save and finalize schedule
```

**Weekly (Admins):**
```
□ Review all section schedules
□ Check for coverage gaps
□ Process employee changes
□ Update shift templates (seasonal)
□ Verify section master assignments
```

**Monthly (Admins):**
```
□ Review all sections' monthly coverage
□ Analyze staffing patterns
□ Plan for next month
□ Update employee status
□ Review and optimize shifts
□ Generate reports (if available)
```

---

This guide covers the most common tasks you'll perform daily. Bookmark it for quick reference!
