# Restaurant Shift Management App - Complete User Workflow

## 🎯 Overview
This document describes the complete journey of a restaurant owner/manager using your shift management application, from discovering the product to daily operations.

---

## 📍 PHASE 1: Discovery & Purchase (Day 0)

### Step 1: Landing on the App
**Page:** `home.html`

You arrive at the application homepage and see:
- **Hero section**: "Run smarter shifts" - explaining the value proposition
- **Key features**: Weekly planning, Monthly views, Admin control
- **Call-to-action**: "Sign Up Now" button leading to pricing

**What you learn:**
- Plan weekly rosters with an intuitive grid
- Visualize monthly coverage
- Manage multiple stores, sections, and employees

---

### Step 2: Exploring Pricing
**Page:** `pricing.html`

You click "Sign Up Now" and land on the pricing page where you can:

**Choose a Plan:**
- **Starter Plan**: ₹799/month (or ₹639/month billed yearly)
  - Up to 20 employees
  - Shift templates
  - Basic attendance
  - Price for additional locations: +₹399/month per location

- **Pro Plan**: ₹1,499/month (or ₹1,199/month billed yearly)
  - Unlimited employees
  - Shift swap approvals
  - GPS attendance
  - Price for additional locations: +₹699/month per location

- **Enterprise Plan**: Custom pricing
  - SSO integration
  - Custom roles
  - Dedicated account manager

**Interactive Calculator:**
- Toggle between Monthly/Yearly billing (save 20% yearly)
- Adjust number of locations with +/- buttons
- See real-time price calculation

**Example:** Pro plan for 3 locations:
- Monthly: ₹1,499 + (2 × ₹699) = ₹2,897/month
- Yearly: ₹1,199 + (2 × ₹559) = ₹2,317/month (billed yearly)

---

### Step 3: Checkout & Application
**Page:** `checkout.html`

Click "Choose Plan" → Redirected to checkout with your selections

**You fill out the application form:**

**A. Business Information**
- Restaurant/Business Name (required) - e.g., "Back to Source Cafe"
- Business Type - Restaurant, Cafe, Fast Food, Fine Dining, Cloud Kitchen, Catering
- Number of Locations - 1-50
- Primary Business Address

**B. Primary Contact**
- Full Name (required)
- Designation - Owner, Manager, etc.
- Email Address (required)
- Phone Number (required)

**C. Additional Information**
- Approximate Number of Employees - 1-10, 11-25, 26-50, 51-100, 100+
- Current System - Manual/Paper, Excel, Other Software, None
- Special Requirements - Any specific needs or questions

**Important Notice:**
> 📋 Your account will be reviewed and approved by the team within **24-48 hours**. You'll receive an email confirmation once your account is ready.

**What happens when you submit:**
1. Form data is sent to Supabase Edge Function (`send-signup-application`)
2. An email is sent to both you and the admin team
3. Success screen shows: "Application Submitted!"
4. You receive confirmation of what's next

---

## 📧 PHASE 2: Approval & Setup (Day 1-2)

### Step 4: Admin Team Review
**Behind the scenes:**
- Admin team receives your application via email
- They review your business details
- They create your tenant account in Supabase:
  - New entry in `tenants` table with your restaurant name
  - Status set to "active"
  - Plan assigned (basic/pro based on your selection)

### Step 5: Account Provisioning
**What the admin team does:**
1. **Creates your SUPERADMIN account:**
   - Uses Edge Function `provision_user`
   - Generates a secure temporary password
   - Creates entry in Supabase Auth
   - Maps you to your tenant in `user_tenants` table with role = "SUPERADMIN"

2. **Sends you credentials via email:**
   - Your login email
   - Temporary password
   - Link to login page
   - Instructions to change password on first login

---

## 🔐 PHASE 3: First Login (Day 2-3)

### Step 6: Initial Login
**Page:** `login.html`

You receive your credentials email and:
1. Visit the login page
2. Enter your email and temporary password
3. System authenticates via Supabase Auth
4. **Automatic behind-the-scenes process:**
   - Queries `user_tenants` table for your account
   - Retrieves: `tenant_id`, `role` (SUPERADMIN), tenant details
   - Sets global session variables:
     - `window.currentTenantId` = Your restaurant's ID
     - `window.currentRole` = "SUPERADMIN"
     - `window.currentTenantPlan` = "basic" or "pro"
   - Stores role in sessionStorage and localStorage

5. **Auto-redirects based on role:**
   - SUPERADMIN/ADMIN → `admin.html`
   - SECTION_MASTER → `section.html`

---

## ⚙️ PHASE 4: Organization Setup (Day 3-5)

### Step 7: Admin Dashboard - Initial Setup
**Page:** `admin.html`

As SUPERADMIN, you land on a comprehensive admin dashboard with tabs:

---

#### **TAB 1: Stores Management**

**First Action: Add Your Restaurant Locations**

Example: You run "Back to Source Cafe" with 2 branches

**Add Store 1:**
```
Store Code: BTS-SCO
Store Name: Back to Source - Sector 9, Chandigarh
Store Address: SCO 12, Sector 9-C, Chandigarh
Status: Active ✓
```

**Add Store 2:**
```
Store Code: BTS-PHC
Store Name: Back to Source - Phase 7, Mohali
Store Address: Shop 45, Phase 7, Mohali
Status: Active ✓
```

**What happens in Supabase:**
```sql
INSERT INTO stores (tenant_id, store_code, store_name, store_address, is_active)
VALUES 
  ('your-tenant-id', 'BTS-SCO', 'Back to Source - Sector 9', '...', true),
  ('your-tenant-id', 'BTS-PHC', 'Back to Source - Phase 7', '...', true)
```

---

#### **TAB 2: Sections Management**

**Second Action: Define Departments/Sections**

For each store, you create sections (departments):

**For Store: BTS-SCO**
```
Section 1:
  Code: SCO-KITCHEN
  Name: Kitchen
  Store: BTS-SCO
  
Section 2:
  Code: SCO-COUNTER
  Name: Front Counter
  Store: BTS-SCO
  
Section 3:
  Code: SCO-BAR
  Name: Beverage Station
  Store: BTS-SCO
```

**For Store: BTS-PHC**
```
Section 1:
  Code: PHC-KITCHEN
  Name: Kitchen
  Store: BTS-PHC
  
Section 2:
  Code: PHC-COUNTER
  Name: Front Counter
  Store: BTS-PHC
```

**What happens in Supabase:**
```sql
INSERT INTO sections (tenant_id, store_id, section_code, section_name, is_active)
VALUES 
  ('your-tenant-id', 'BTS-SCO-id', 'SCO-KITCHEN', 'Kitchen', true),
  ('your-tenant-id', 'BTS-SCO-id', 'SCO-COUNTER', 'Front Counter', true),
  ...
```

---

#### **TAB 3: Employees Management**

**Third Action: Add Your Team Members**

**Example Employees:**

**Employee 1 - Kitchen Staff:**
```
Employee Code: EMP001
Full Name: Rahul Kumar
Email: rahul@backtosource.com
Store: BTS-SCO
Section: Kitchen (SCO-KITCHEN)
Status: Active
```

**Employee 2 - Counter Staff:**
```
Employee Code: EMP002
Full Name: Priya Sharma
Email: priya@backtosource.com
Store: BTS-SCO
Section: Front Counter (SCO-COUNTER)
Status: Active
```

**Employee 3 - Kitchen Manager:**
```
Employee Code: EMP003
Full Name: Amit Singh
Email: amit@backtosource.com
Store: BTS-SCO
Section: Kitchen (SCO-KITCHEN)
Status: Active
```

...and so on for all your staff.

**What happens in Supabase:**
```sql
INSERT INTO employees (tenant_id, employee_code, full_name, email, store_id, section_id, status)
VALUES 
  ('your-tenant-id', 'EMP001', 'Rahul Kumar', 'rahul@...', 'BTS-SCO-id', 'SCO-KITCHEN-id', 'active'),
  ('your-tenant-id', 'EMP002', 'Priya Sharma', 'priya@...', 'BTS-SCO-id', 'SCO-COUNTER-id', 'active'),
  ...
```

---

#### **TAB 4: Section Masters (In-Charge Assignment)**

**Fourth Action: Assign Section In-Charges**

You want Amit Singh to manage the Kitchen section:

```
Section: Kitchen (SCO-KITCHEN)
In-Charge: Amit Singh (EMP003)
```

You want Priya Sharma to manage the Front Counter:

```
Section: Front Counter (SCO-COUNTER)
In-Charge: Priya Sharma (EMP002)
```

**What happens:**
1. Entry created in `section_masters` table
2. These employees can now access the Section Master interface
3. They can only manage their assigned sections

**In Supabase:**
```sql
INSERT INTO section_masters (tenant_id, employee_id, section_id)
VALUES 
  ('your-tenant-id', 'amit-employee-id', 'SCO-KITCHEN-id'),
  ('your-tenant-id', 'priya-employee-id', 'SCO-COUNTER-id')
```

---

#### **TAB 5: Shifts Management**

**Fifth Action: Define Shift Templates**

Create reusable shift templates for each section:

**For Kitchen Section:**
```
Shift 1:
  Code: KITCHEN-MORNING
  Name: Morning Shift
  From: 06:00
  To: 14:00
  
Shift 2:
  Code: KITCHEN-EVENING
  Name: Evening Shift
  From: 14:00
  To: 22:00
  
Shift 3:
  Code: KITCHEN-NIGHT
  Name: Night Shift (Prep)
  From: 22:00
  To: 02:00
```

**For Counter Section:**
```
Shift 1:
  Code: COUNTER-DAY
  Name: Day Shift
  From: 09:00
  To: 17:00
  
Shift 2:
  Code: COUNTER-EVENING
  Name: Evening Shift
  From: 17:00
  To: 01:00
```

**What happens in Supabase:**
```sql
INSERT INTO shifts (tenant_id, section_id, shift_code, shift_name, from_time, to_time, is_active)
VALUES 
  ('your-tenant-id', 'SCO-KITCHEN-id', 'KITCHEN-MORNING', 'Morning Shift', '06:00', '14:00', true),
  ('your-tenant-id', 'SCO-KITCHEN-id', 'KITCHEN-EVENING', 'Evening Shift', '14:00', '22:00', true),
  ...
```

---

#### **TAB 6: Admin Users (Optional)**

**Sixth Action: Add Additional Admins**

If you want to add another person with admin access:

```
Email: manager@backtosource.com
Full Name: Neha Verma
Role: ADMIN
```

**What happens:**
1. Edge Function `provision_user` is called
2. Creates Supabase Auth account with temp password
3. Maps to your tenant in `user_tenants` with role "ADMIN"
4. You receive the temp password to share with them
5. They can now login and access admin dashboard

---

## 📅 PHASE 5: Daily Operations - Shift Planning

### Step 8: Section Master Interface
**Page:** `section.html`

Now the real work begins! Section in-charges (or you as admin) plan weekly shifts.

---

#### **Scenario: Planning Week of November 18-24, 2025**

**Amit Singh (Kitchen Manager) logs in:**
1. Email: amit@backtosource.com
2. System recognizes him as SECTION_MASTER
3. Auto-redirects to `section.html`

**His View:**

**Section Selector Dropdown:**
```
Select Section In-charge:
  ☑️ Kitchen (SCO-KITCHEN)  ← Only section he manages
```

**Week Selector:**
```
Week: Nov 18 - Nov 24, 2025
```

**The Shift Planning Grid Appears:**

```
┌──────────────┬────────┬────────┬────────┬────────┬────────┬────────┬────────┐
│ Employee     │  Mon   │  Tue   │  Wed   │  Thu   │  Fri   │  Sat   │  Sun   │
├──────────────┼────────┼────────┼────────┼────────┼────────┼────────┼────────┤
│ Rahul Kumar  │ [    ] │ [    ] │ [    ] │ [    ] │ [    ] │ [    ] │ [    ] │
│ (EMP001)     │        │        │        │        │        │        │        │
├──────────────┼────────┼────────┼────────┼────────┼────────┼────────┼────────┤
│ Amit Singh   │ [    ] │ [    ] │ [    ] │ [    ] │ [    ] │ [    ] │ [    ] │
│ (EMP003)     │        │        │        │        │        │        │        │
├──────────────┼────────┼────────┼────────┼────────┼────────┼────────┼────────┤
│ Vishal Gupta │ [    ] │ [    ] │ [    ] │ [    ] │ [    ] │ [    ] │ [    ] │
│ (EMP005)     │        │        │        │        │        │        │        │
└──────────────┴────────┴────────┴────────┴────────┴────────┴────────┴────────┘

Available Shifts:
  🌅 Morning Shift (06:00-14:00)
  🌆 Evening Shift (14:00-22:00)
  🌙 Night Shift (22:00-02:00)
```

---

#### **Amit Plans the Week:**

**Monday:**
- Rahul Kumar → Morning Shift ✓
- Amit Singh → Evening Shift ✓
- Vishal Gupta → Night Shift ✓

**Tuesday:**
- Rahul Kumar → Evening Shift ✓
- Amit Singh → Morning Shift ✓
- Vishal Gupta → OFF

**Wednesday:**
- Rahul Kumar → OFF
- Amit Singh → Morning Shift ✓
- Vishal Gupta → Evening Shift ✓

... and so on for the whole week.

---

#### **Behind the Scenes - Data Flow:**

**When Amit loads the grid:**
```javascript
RosterAPI.readSectionRoster({
  section_id: 'SCO-KITCHEN-id',
  week_start: '2025-11-18'
})
```

**Supabase Queries:**
1. **Fetch employees** in this section:
```sql
SELECT id, employee_code, full_name 
FROM employees 
WHERE tenant_id = 'your-tenant-id' 
  AND section_id = 'SCO-KITCHEN-id'
ORDER BY full_name
```

2. **Fetch available shifts** for this section:
```sql
SELECT id, shift_code, shift_name, from_time, to_time 
FROM shifts 
WHERE tenant_id = 'your-tenant-id' 
  AND section_id = 'SCO-KITCHEN-id' 
  AND is_active = true
ORDER BY from_time
```

3. **Fetch existing assignments** for this week:
```sql
SELECT employee_id, shift_id, work_date 
FROM shift_assignments 
WHERE tenant_id = 'your-tenant-id' 
  AND section_id = 'SCO-KITCHEN-id' 
  AND work_date >= '2025-11-18' 
  AND work_date < '2025-11-25'
```

**Returns:**
```javascript
{
  employees: [
    { id: 'emp001-id', code: 'EMP001', name: 'Rahul Kumar' },
    { id: 'emp003-id', code: 'EMP003', name: 'Amit Singh' },
    { id: 'emp005-id', code: 'EMP005', name: 'Vishal Gupta' }
  ],
  shifts: [
    { id: 'shift1-id', code: 'KITCHEN-MORNING', name: 'Morning Shift', from_time: '06:00', to_time: '14:00' },
    { id: 'shift2-id', code: 'KITCHEN-EVENING', name: 'Evening Shift', from_time: '14:00', to_time: '22:00' },
    { id: 'shift3-id', code: 'KITCHEN-NIGHT', name: 'Night Shift', from_time: '22:00', to_time: '02:00' }
  ],
  assignments: [
    // Any previously saved assignments for this week
  ]
}
```

---

#### **When Amit Saves the Shifts:**

Clicks: **"Save Shifts"** button

```javascript
RosterAPI.saveSectionRoster({
  section_id: 'SCO-KITCHEN-id',
  week_start: '2025-11-18',
  assignments: [
    { employee_id: 'emp001-id', shift_id: 'shift1-id', work_date: '2025-11-18' },
    { employee_id: 'emp003-id', shift_id: 'shift2-id', work_date: '2025-11-18' },
    { employee_id: 'emp005-id', shift_id: 'shift3-id', work_date: '2025-11-18' },
    { employee_id: 'emp003-id', shift_id: 'shift1-id', work_date: '2025-11-19' },
    { employee_id: 'emp001-id', shift_id: 'shift2-id', work_date: '2025-11-19' },
    // ... all week assignments
  ]
})
```

**Supabase Operation (UPSERT):**
```sql
INSERT INTO shift_assignments 
  (tenant_id, section_id, employee_id, shift_id, work_date)
VALUES
  ('your-tenant-id', 'SCO-KITCHEN-id', 'emp001-id', 'shift1-id', '2025-11-18'),
  ('your-tenant-id', 'SCO-KITCHEN-id', 'emp003-id', 'shift2-id', '2025-11-18'),
  ('your-tenant-id', 'SCO-KITCHEN-id', 'emp005-id', 'shift3-id', '2025-11-18'),
  -- ... all assignments
ON CONFLICT (tenant_id, section_id, employee_id, work_date)
DO UPDATE SET shift_id = EXCLUDED.shift_id
```

**Success message:** ✅ "Shifts saved successfully!"

---

### Step 9: Monthly View

After saving weekly shifts, Amit can see the **Monthly Assignments** section below:

**Monthly Calendar View for November 2025:**

```
┌─────────────────────────────────────────────────────────────┐
│              Kitchen Section - November 2025                │
├──────────────┬────────────────────────────────────────────┐│
│ Date         │ Assignments                                ││
├──────────────┼────────────────────────────────────────────┤│
│ Nov 18 (Mon) │ Rahul: Morning, Amit: Evening, Vishal: Night │
│ Nov 19 (Tue) │ Amit: Morning, Rahul: Evening              ││
│ Nov 20 (Wed) │ Amit: Morning, Vishal: Evening             ││
│ Nov 21 (Thu) │ Rahul: Morning, Vishal: Evening            ││
│ Nov 22 (Fri) │ Rahul: Morning, Amit: Evening              ││
│ Nov 23 (Sat) │ Vishal: Morning, Amit: Evening             ││
│ Nov 24 (Sun) │ Rahul: Morning, Vishal: Evening            ││
│     ...      │                                            ││
└──────────────┴────────────────────────────────────────────┘│
```

---

## 🔄 PHASE 6: Real-Time Collaboration

### Step 10: Multi-User Collaboration

**Real-time sync in action:**

**Scenario 1: Admin adds a new employee**
- You (SUPERADMIN) add a new employee "Ravi Patel" to Kitchen
- **Instantly**, Amit's dropdown in Section Master page auto-updates
- No page refresh needed!

**How it works:**
```javascript
// Supabase Realtime listens to employees table
sb.channel('admin-dropdowns')
  .on('postgres_changes', {
    table: 'employees',
    filter: `tenant_id=eq.your-tenant-id`
  }, async () => {
    // Auto-refresh employee dropdowns
    await populateEmployeeDropdowns();
  })
```

**Scenario 2: You change a shift template**
- You edit "Morning Shift" time from 06:00-14:00 to 07:00-15:00
- **Instantly**, all section masters see updated shift times
- Their current assignments remain intact

---

## 🎯 PHASE 7: Advanced Features

### Step 11: Leave Management (Section Master)

Section masters can manage employee leave:

**Amit wants to mark Rahul as on leave for Nov 25:**
1. Switch to "Leave Management" tab
2. Select employee: Rahul Kumar
3. Select date: Nov 25, 2025
4. Mark as leave
5. System removes any shift assignments for that day

---

### Step 12: Access Control in Action

**Role-based permissions:**

**SUPERADMIN (You):**
- ✅ Access all stores
- ✅ Access all sections
- ✅ Create/edit/delete everything
- ✅ Add admin users
- ✅ View and modify all shifts

**ADMIN (Neha Verma):**
- ✅ Access all stores in your tenant
- ✅ Access all sections in your tenant
- ✅ Create/edit employees, sections, shifts
- ❌ Cannot create other admins
- ✅ View and modify all shifts

**SECTION_MASTER (Amit Singh):**
- ✅ Access ONLY Kitchen section (his assigned section)
- ✅ View employees in Kitchen
- ✅ Plan/modify shifts for Kitchen only
- ❌ Cannot access Counter section
- ❌ Cannot create employees or sections
- ❌ Cannot add other section masters

**Security Implementation:**
```javascript
// Before loading any section data
const hasAccess = await verifySectionAccess(sectionId);

if (window.currentRole === 'SECTION_MASTER') {
  // Check section_masters table
  // Only proceed if employee_id is mapped to this section_id
}
```

---

## 📊 PHASE 8: Reporting & Analytics

### Step 13: Admin Dashboard Overview

**Your admin dashboard shows:**

**Stores Summary:**
```
Total Stores: 2
Active: 2
Inactive: 0
```

**Sections Summary:**
```
Total Sections: 5
BTS-SCO: 3 sections
BTS-PHC: 2 sections
```

**Employees Summary:**
```
Total Employees: 15
Active: 14
Inactive: 1
```

**Shifts Summary:**
```
Total Active Shifts: 8
Across all sections
```

---

## 🔧 PHASE 9: Ongoing Management

### Typical Weekly Routine:

**Every Monday (You - SUPERADMIN):**
- Review all sections' weekly plans
- Check for coverage gaps
- Approve any special requests

**Every Sunday (Section Masters):**
- Plan next week's shifts
- Account for any leaves
- Ensure adequate coverage

**As needed:**
- Add new employees when hired
- Deactivate employees who leave
- Adjust shift timings seasonally
- Add new stores when expanding

---

## 🎨 Key Features Summary

### 1. **Multi-Tenancy**
- Each restaurant chain is completely isolated
- Data never mixes between tenants
- Secure tenant-based filtering

### 2. **Role-Based Access**
- 3 roles with different permissions
- Automatic role-based redirects
- Section-level access control

### 3. **Real-Time Updates**
- No page refreshes needed
- Instant sync across users
- Collaborative planning

### 4. **Flexible Shift Planning**
- Weekly grid interface
- Monthly overview
- Reusable shift templates

### 5. **Scalable Structure**
- Multiple stores
- Multiple sections per store
- Unlimited employees (Pro plan)
- Flexible shift definitions

---

## 📱 Mobile & Desktop Experience

The app is fully responsive:
- **Desktop**: Full grid view with all features
- **Mobile**: Optimized for on-the-go access
- **Tablet**: Best of both worlds

---

## 🔐 Security Features

1. **Authentication**: Supabase Auth with JWT tokens
2. **Row Level Security**: Enforced at database level
3. **Tenant Isolation**: All queries filtered by tenant_id
4. **Role Verification**: Server-side access control
5. **Section Access Control**: Section masters can only access their sections

---

## 💡 Pro Tips for Smooth Operation

1. **Set up your organization structure first:**
   - Stores → Sections → Employees → Shifts

2. **Assign section masters early:**
   - Distribute planning responsibility
   - Reduce your workload

3. **Use consistent naming:**
   - Clear section codes (e.g., SCO-KITCHEN)
   - Meaningful employee codes

4. **Plan shifts weekly:**
   - More flexibility than monthly
   - Easier to adjust for changes

5. **Review monthly view regularly:**
   - Spot coverage patterns
   - Identify staffing gaps

---

## 🎉 Success!

You now have a fully operational shift management system that:
- ✅ Manages multiple restaurant locations
- ✅ Organizes staff by sections
- ✅ Plans shifts efficiently
- ✅ Collaborates in real-time
- ✅ Scales with your business

Your team can focus on running great restaurants instead of wrestling with spreadsheets! 🍽️
