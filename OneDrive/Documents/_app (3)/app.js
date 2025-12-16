
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
(function () {
  const originalAddEventListener = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    try {
      return originalAddEventListener.call(this, type, listener, options);
    } catch (error) {
      console.warn('Event listener error caught:', error);
    }
  };
})();

// ---- bootstrap: placeholder monthly renderer + call queue ----
(function () {
  window.__rsmMonthlyQueue = window.__rsmMonthlyQueue || [];
  if (typeof window.renderMonthlyAssignments !== "function") {
    window.renderMonthlyAssignments = async function (...args) {
      window.__rsmMonthlyQueue.push(args);
      console.warn("[monthly] renderer not ready; queued call", args);
    };
  }
})();

/* ------------------ 1) Supabase client ------------------ */
const SUPABASE_URL = "https://qociugxzqmhtlhtqyxmu.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InFvY2l1Z3h6cW1odGxodHF5eG11Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTcwODU4ODAsImV4cCI6MjA3MjY2MTg4MH0.RfzpvUZ1wmsN5O5F0AWtDH2XZ0lyi44rKOFIg83SYUc";

// One global client and a couple of globals the UI reads:
window.__adminCache = { stores: [], sections: [], employees: [] };
window.sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const sb = window.sb;
window.currentUserId = null;
window.currentTenantId = null;
window.currentRole = null;
window.currentTenantPlan = null;
window.toast = window.toast ?? ((m) => { console.log("[INFO]", m); alert(m); });

// Immediately restore role from storage to prevent race conditions on page load
(function restoreRoleFromStorage() {
  try {
    const storedRole = sessionStorage.getItem('userRole') || localStorage.getItem('userRole');
    if (storedRole && ['SUPERADMIN', 'ADMIN', 'SECTION_MASTER', 'REPORTING_MANAGER'].includes(storedRole)) {
      window.currentRole = storedRole;
      console.log('[INIT] Restored role from storage:', storedRole);
    }
  } catch (e) {
    console.warn('[INIT] Could not restore role from storage:', e);
  }
})();

// --- Render the auth chip with EMAIL ---
function renderAuthChip(session) {
  const chip = document.getElementById('auth-chip');
  if (!chip) return;

  if (!session || !session.user) {
    chip.hidden = true;
    chip.setAttribute('hidden', '');
    chip.title = 'Not signed in';
    const nameEl = chip.querySelector('#auth-name');
    const avEl = chip.querySelector('#auth-avatar');
    if (nameEl) nameEl.textContent = '';
    if (avEl) avEl.textContent = '';
    return;
  }

  const email = session.user.email || '';
  const initials = (email && email[0] ? email[0] : 'U').toUpperCase();

  chip.querySelector('#auth-name').textContent = email || '—';
  chip.querySelector('#auth-avatar').textContent = initials;
  chip.title = email ? `Signed in as ${email}` : 'Signed in';
  chip.hidden = false;
  chip.removeAttribute('hidden');
}

// Global flags to prevent auth operation interference
let isLoggingOut = false;
let isLoggingIn = false;

// Centralized logout function with timeout protection
async function performLogout() {
  if (isLoggingOut) {
    console.log('[AUTH] Logout already in progress...');
    return;
  }

  isLoggingOut = true;
  console.log('[AUTH] Starting logout...');

  try {
    // Clear local state immediately
    window.currentUserId = null;
    window.currentTenantId = null;
    window.currentRole = null;
    window.currentTenantPlan = null;

    // Clear storage
    try {
      sessionStorage.clear();
      localStorage.removeItem('userRole');
      sessionStorage.removeItem('hasRedirectedAfterLogin');
    } catch (err) {
      console.warn('[AUTH] Could not clear storage:', err);
    }

    // Sign out from Supabase with timeout
    const signOutPromise = sb.auth.signOut();
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Logout timeout')), 5000)
    );

    await Promise.race([signOutPromise, timeoutPromise])
      .catch(err => {
        console.error('[AUTH] Logout error (will redirect anyway):', err);
      });

    // Force UI update
    renderAuthChip(null);

    console.log('[AUTH] Logout complete, redirecting...');

    // Always redirect to login, even if signOut failed
    window.location.href = '/login.html';

  } catch (err) {
    console.error('[AUTH] Logout failed:', err);
    // Still try to redirect
    renderAuthChip(null);
    window.location.href = '/login.html';
  } finally {
    // Reset flag after a delay (in case redirect fails)
    setTimeout(() => {
      isLoggingOut = false;
    }, 2000);
  }
}

// --- Init once per page
async function initAuthChip() {
  const { data: { session } } = await sb.auth.getSession();
  renderAuthChip(session);

  // Update on any auth change (login, logout, token refresh)
  sb.auth.onAuthStateChange((event, newSession) => {
    // Don't interfere if we're manually logging out
    if (isLoggingOut) {
      console.log('[AUTH] Ignoring auth state change during manual logout');
      return;
    }

    console.log('[AUTH] Auth state changed:', event);

    if (event === 'SIGNED_OUT' || !newSession) {
      renderAuthChip(null);
    } else {
      renderAuthChip(newSession);
    }
  });

  // Attach logout handler to the button in auth chip
  const logoutBtn = document.getElementById('auth-logout-btn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();

      if (!confirm('Are you sure you want to log out?')) {
        return;
      }

      await performLogout();
    });
  }
}

document.addEventListener('DOMContentLoaded', initAuthChip);






// ---- Robust element finder for the front Section In-charge select
function getInchargeSelectEl() {
  return document.getElementById('section-incharge-select') ||   // main id
    document.getElementById('section-incharge-select') ||   // alt id
    document.getElementById('sectionInchargeSelect') ||     // alt id
    (() => {
      // fallback: find by the "Section In-charge" label
      const lbl = Array.from(document.querySelectorAll('label'))
        .find(l => /section\s*-?\s*in-?charge/i.test(l.textContent || ''));
      if (lbl) {
        const forId = lbl.getAttribute('for');
        if (forId) return document.getElementById(forId);
        const nearby = lbl.parentElement?.querySelector('select');
        if (nearby) return nearby;
      }
      return null;
    })();
}


function setUserRole(role) {
  console.log('[ROLE] Setting user role:', role);

  // Set in multiple places for cross-page availability
  window.currentRole = role;
  window.currentUserRole = role; // Alternative reference

  // Persist in sessionStorage for pricing page
  if (role) {
    try {
      sessionStorage.setItem('userRole', role);
      localStorage.setItem('userRole', role); // Also in localStorage as backup
    } catch (e) {
      console.warn('[ROLE] Could not persist role to storage:', e);
    }
  } else {
    try {
      sessionStorage.removeItem('userRole');
      localStorage.removeItem('userRole');
    } catch (e) {
      console.warn('[ROLE] Could not clear role from storage:', e);
    }
  }

  // Trigger navigation updates
  updateNavigationForRole();

  // Dispatch custom event for other pages to listen
  try {
    window.dispatchEvent(new CustomEvent('roleUpdated', { detail: { role } }));
  } catch (e) {
    console.warn('[ROLE] Could not dispatch roleUpdated event:', e);
  }
}


// ---- Wait until the select exists, then run a function once
function whenInchargeSelectReady(fn) {
  const tryNow = () => {
    const el = getInchargeSelectEl();
    if (el) { fn(el); return; }
    setTimeout(tryNow, 200);
  };
  tryNow();
}


// --- DEPRECATION SHIMS: disable old Google Sheets code ---
window.fetchSavedMonthFromServer = async function () {
  // Old Google Apps Script call (required an ID token). Not used anymore.
  return { ok: true, data: null };
};

window.syncSavedMonthForView = async function () {
  // No-op now. The roster is loaded directly from Supabase below.
  return;
};

// ====== EMPLOYEE CREATE FUNCTION WITH AUDIT LOGGING ======
/**
 * Creates a new employee record with validation and audit logging
 * @param {object} employeeData - Object containing employee fields
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function createEmployee(employeeData) {
  try {
    console.log('[createEmployee] Starting creation with data:', employeeData);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can create employees';
      console.error('[createEmployee]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[createEmployee]', error);
      return { success: false, error };
    }

    if (!employeeData || typeof employeeData !== 'object') {
      const error = 'Invalid parameters: employeeData object is required';
      console.error('[createEmployee]', error);
      return { success: false, error };
    }

    // 2. Validate required fields
    if (!employeeData.employee_code || !employeeData.employee_code.trim()) {
      return { success: false, error: 'Employee code is required' };
    }

    if (!employeeData.full_name || !employeeData.full_name.trim()) {
      return { success: false, error: 'Full name is required' };
    }

    if (!employeeData.store_id) {
      return { success: false, error: 'Store is required' };
    }

    if (!employeeData.section_id) {
      return { success: false, error: 'Section is required' };
    }

    // 3. Check if employee code already exists
    const { data: existingEmployee, error: checkError } = await sb
      .from('employees')
      .select('id, employee_code')
      .eq('tenant_id', window.currentTenantId)
      .eq('employee_code', employeeData.employee_code)
      .maybeSingle();

    if (checkError) {
      console.error('[createEmployee] Check error:', checkError);
      return { success: false, error: `Failed to check existing employee: ${checkError.message}` };
    }

    if (existingEmployee) {
      return { success: false, error: `Employee code '${employeeData.employee_code}' already exists` };
    }

    // 4. Validate email format if provided
    if (employeeData.email && employeeData.email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(employeeData.email)) {
        return { success: false, error: 'Invalid email format' };
      }
    }

    // 5. Build insert payload with defaults
    const insertPayload = {
      tenant_id: window.currentTenantId,
      employee_code: employeeData.employee_code.trim(),
      full_name: employeeData.full_name.trim(),
      email: employeeData.email?.trim() || null,
      store_id: employeeData.store_id,
      section_id: employeeData.section_id,
      status: employeeData.status || 'ACTIVE',
      // Personal details
      fh_name: employeeData.fh_name?.trim() || null,
      gender: employeeData.gender || null,
      dob: employeeData.dob || null,
      marital_status: employeeData.marital_status || null,
      religion: employeeData.religion?.trim() || null,
      mobile: employeeData.mobile?.trim() || null,
      // Address
      address: employeeData.address?.trim() || null,
      city: employeeData.city?.trim() || null,
      state: employeeData.state?.trim() || null,
      pin: employeeData.pin?.trim() || null,
      // Employment
      designation: employeeData.designation?.trim() || null,
      grade: employeeData.grade?.trim() || null,
      doj: employeeData.doj || null,
      // Financial
      uan: employeeData.uan?.trim() || null,
      esic: employeeData.esic?.trim() || null,
      bank_name: employeeData.bank_name?.trim() || null,
      bank_account_no: employeeData.bank_account_no?.trim() || null,
      ifsc_code: employeeData.ifsc_code?.trim() || null,
      // Documents
      pan_no: employeeData.pan_no?.trim() || null,
      aadhaar_no: employeeData.aadhaar_no?.trim() || null,
      // Metadata
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      updated_by: window.currentUserId
    };

    console.log('[createEmployee] Insert payload:', insertPayload);

    // 6. Insert employee record
    const { data: newEmployee, error: insertError } = await sb
      .from('employees')
      .insert([insertPayload])
      .select()
      .single();

    if (insertError) {
      console.error('[createEmployee] Insert error:', insertError);
      return { success: false, error: `Failed to create employee: ${insertError.message}` };
    }

    console.log('[createEmployee] Successfully created employee:', newEmployee);

    // 7. Log audit change for CREATE action
    const auditResult = await window.logAuditChange(
      'employees',
      newEmployee.id,
      'CREATE',
      null,
      insertPayload,
      `Created employee: ${employeeData.employee_code} - ${employeeData.full_name}`
    );

    if (!auditResult.success) {
      console.warn('[createEmployee] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 8. Return success with created employee data
    return {
      success: true,
      data: newEmployee,
      message: 'Employee created successfully'
    };

  } catch (err) {
    console.error('[createEmployee] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.createEmployee = createEmployee;

// ====== EMPLOYEE UPDATE FUNCTION WITH AUDIT LOGGING ======
/**
 * Updates an employee record with validation and audit logging
 * @param {string} employeeId - UUID of the employee to update
 * @param {object} updates - Object containing fields to update
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function updateEmployee(employeeId, updates) {
  try {
    console.log('[updateEmployee] Starting update for employee:', employeeId);
    console.log('[updateEmployee] Updates:', updates);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can update employees';
      console.error('[updateEmployee]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[updateEmployee]', error);
      return { success: false, error };
    }

    if (!employeeId || !updates || typeof updates !== 'object') {
      const error = 'Invalid parameters: employeeId and updates object are required';
      console.error('[updateEmployee]', error);
      return { success: false, error };
    }

    // 2. Fetch current employee data from database
    const { data: currentEmployee, error: fetchError } = await sb
      .from('employees')
      .select('*')
      .eq('id', employeeId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[updateEmployee] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch employee: ${fetchError.message}` };
    }

    if (!currentEmployee) {
      return { success: false, error: 'Employee not found' };
    }

    console.log('[updateEmployee] Current employee data:', currentEmployee);

    // 6. Validate that employee_code cannot be changed (immutable field)
    if (updates.employee_code !== undefined && updates.employee_code !== currentEmployee.employee_code) {
      const error = 'Employee code cannot be changed after creation. This field is immutable.';
      console.error('[updateEmployee]', error);
      return { success: false, error };
    }

    // 7. If email is being changed, check if employee is a section master
    if (updates.email !== undefined && updates.email !== currentEmployee.email) {
      console.log('[updateEmployee] Email change detected, checking section master status');

      // Check if employee is a section master by querying section_masters table
      const { data: sectionMasterAssignments, error: smError } = await sb
        .from('section_masters')
        .select('section_id, sections!section_id(section_name, section_code)')
        .eq('employee_id', employeeId)
        .eq('tenant_id', window.currentTenantId);

      if (smError) {
        console.error('[updateEmployee] Error checking section master status:', smError);
        // Continue with update if check fails (don't block on error)
      }

      if (sectionMasterAssignments && sectionMasterAssignments.length > 0) {
        const sections = sectionMasterAssignments
          .map(sm => sm.sections?.section_name || sm.sections?.section_code || 'Unknown')
          .filter(name => name !== 'Unknown')
          .join(', ');

        const error = `Cannot change email for section master. This employee is Section Master for: ${sections}. ` +
          `Section master access is tied to their email for authentication. ` +
          `Please remove section master assignments first if you need to change the email.`;

        console.error('[updateEmployee]', error);
        return { success: false, error };
      }
    }

    // 3. Calculate which fields actually changed (compare old vs new)
    const changedFields = {};
    const oldValues = {};
    const newValues = {};

    for (const [key, newValue] of Object.entries(updates)) {
      // Skip internal fields
      if (['id', 'tenant_id', 'created_at', 'updated_at', 'updated_by'].includes(key)) {
        continue;
      }

      const oldValue = currentEmployee[key];

      // Compare values (handle null/undefined equality)
      const isDifferent = oldValue !== newValue &&
        !(oldValue == null && newValue == null);

      if (isDifferent) {
        changedFields[key] = newValue;
        oldValues[key] = oldValue;
        newValues[key] = newValue;
      }
    }

    console.log('[updateEmployee] Changed fields:', changedFields);

    // 4. If no fields changed, return early with message
    if (Object.keys(changedFields).length === 0) {
      console.log('[updateEmployee] No changes detected');
      return {
        success: true,
        message: 'No changes detected',
        data: currentEmployee
      };
    }

    // 8. Update the employee record with changed fields
    // Note: employees table doesn't have updated_at/updated_by columns
    const updatePayload = {
      ...changedFields
    };

    console.log('[updateEmployee] Update payload:', updatePayload);

    const { data: updatedEmployee, error: updateError } = await sb
      .from('employees')
      .update(updatePayload)
      .eq('id', employeeId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[updateEmployee] Update error:', updateError);
      return { success: false, error: `Failed to update employee: ${updateError.message}` };
    }

    console.log('[updateEmployee] Successfully updated employee:', updatedEmployee);

    // 9. Call logAuditChange() with old and new values (only changed fields)
    const auditResult = await window.logAuditChange(
      'employees',
      employeeId,
      'UPDATE',
      oldValues,
      newValues,
      `Updated employee: ${Object.keys(changedFields).join(', ')}`
    );

    if (!auditResult.success) {
      console.warn('[updateEmployee] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 10. Return the updated employee data
    return {
      success: true,
      data: updatedEmployee,
      message: `Successfully updated ${Object.keys(changedFields).length} field(s)`
    };

  } catch (err) {
    // 11. Handle all errors with try/catch
    console.error('[updateEmployee] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.updateEmployee = updateEmployee;

/* ====== GOOGLE SHEETS â†' SUPABASE ADAPTER (keep your UI the same) ====== */
/* Expected by the old grid:
   - readSectionRoster({ section_id, week_start }) -> { employees, shifts, assignments }
   - saveSectionRoster({ section_id, week_start, assignments }) -> { ok: true }
   Structures:
   employees: [{ id, code, name }]
   shifts:    [{ id, code, name, from_time, to_time }]
   assignments: [{ employee_id, shift_id, work_date }]  // one row per (emp,shift,day)
*/

window.RosterAPI = {
  // weekStart must be an ISO date string (e.g., "2025-09-08") for the Monday/Sun start you use
  async readSectionRoster({ section_id, week_start }) {
    if (!window.currentTenantId || !section_id) {
      return { employees: [], shifts: [], assignments: [] };
    }

    // SECURITY: Verify section access
    const hasAccess = await window.verifySectionAccess(section_id);
    if (!hasAccess) {
      console.warn(`Unauthorized access attempt to section: ${section_id}`);
      return { employees: [], shifts: [], assignments: [] };
    }

    // 1) Employees in the section
    const { data: empRows, error: empErr } = await sb
      .from("employees")
      .select("id, employee_code, full_name")
      .eq("tenant_id", window.currentTenantId)
      .eq("section_id", section_id)
      .order("full_name");
    if (empErr) throw empErr;
    const employees = (empRows || []).map(e => ({
      id: e.id, code: e.employee_code || "", name: e.full_name || ""
    }));

    // 2) Shifts for the section
    const { data: shiftRows, error: shiftErr } = await sb
      .from("shifts")
      .select("id, shift_code, shift_name, from_time, to_time")
      .eq("tenant_id", window.currentTenantId)
      .eq("section_id", section_id)
      .eq("is_active", true)
      .order("from_time");
    if (shiftErr) throw shiftErr;
    const shifts = (shiftRows || []).map(s => ({
      id: s.id, code: s.shift_code, name: s.shift_name, from_time: s.from_time, to_time: s.to_time
    }));

    // 3) Existing assignments for that week
    // We assume you created table public.shift_assignments:
    // (tenant_id uuid, section_id uuid, employee_id uuid, shift_id uuid, work_date date, primary key (...))
    // If your week is Mon-Sun, fetch 7 days starting week_start.
    const start = dateFromYMDLocal(week_start);
    const end = addDaysLocal(start, 7); // exclusive upper bound

    const { data: asgRows, error: asgErr } = await sb
      .from('shift_assignments')
      .select('employee_id, shift_id, work_date')
      .eq('tenant_id', window.currentTenantId)
      .eq('section_id', section_id)
      .gte('work_date', start.toISOString().slice(0, 10))
      .lt('work_date', end.toISOString().slice(0, 10));
    if (asgErr) throw asgErr;

    const assignments = (asgRows || []).map(a => ({
      employee_id: a.employee_id, shift_id: a.shift_id, work_date: a.work_date
    }));

    return { employees, shifts, assignments };
  },

  // ---- put this exactly where your current saveSectionRoster is defined ----
  async saveSectionRoster({ section_id, week_start, assignments }) {
    console.log("[saveSectionRoster] Starting save for section:", section_id, "week:", week_start);

    if (!window.currentTenantId || !section_id) {
      const error = new Error("Missing tenant/section");
      console.error("[saveSectionRoster] Validation failed:", error.message);
      throw error;
    }

    console.log("[saveSectionRoster] Tenant:", window.currentTenantId, "Role:", window.currentRole);

    // SECURITY: Verify section access
    console.log("[saveSectionRoster] Verifying section access...");
    const hasAccess = await window.verifySectionAccess(section_id);
    console.log("[saveSectionRoster] Access granted:", hasAccess);

    if (!hasAccess) {
      const error = new Error("You don't have permission to modify this section");
      console.error("[saveSectionRoster] Access denied for section:", section_id);
      throw error;
    }

    // Local ymd helper (scoped here so we don't redeclare globally)
    const ymdLocal = (d) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const dd = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${dd}`;
    };

    // Normalize: one row per (employee_id, work_date). Last selected shift wins.
    const byKey = new Map();
    (assignments || []).forEach(a => {
      if (!a.employee_id || !a.work_date) return;
      const key = `${a.employee_id}__${a.work_date}`;
      byKey.set(key, {
        tenant_id: window.currentTenantId,
        section_id: section_id,
        employee_id: a.employee_id,
        work_date: a.work_date,             // "YYYY-MM-DD" (LOCAL)
        shift_id: a.shift_id || null,
        created_by: window.currentUserId
      });
    });
    const rows = Array.from(byKey.values());

    console.log("[UPSERT] rows (deduped):", rows.length);
    console.table(rows);

    if (!rows.length) {
      console.warn("[UPSERT] nothing to save for this selection.");
      return { ok: true, upserted: 0, verify_count: 0, rows: [] };
    }

    // Delete existing assignments for this week first to avoid conflicts
    const start = new Date(week_start);
    const end = new Date(start);
    end.setDate(start.getDate() + 7);

    console.log("[DELETE] Removing existing assignments for week:", week_start);

    // Use a transaction-like approach: delete, wait, then insert
    const { error: deleteError, count: deleteCount } = await sb
      .from("shift_assignments")
      .delete()
      .eq("tenant_id", window.currentTenantId)
      .eq("section_id", section_id)
      .gte("work_date", ymdLocal(start))
      .lt("work_date", ymdLocal(end));

    if (deleteError) {
      console.error("[DELETE] error:", deleteError);
      throw new Error("Failed to clear existing assignments: " + deleteError.message);
    }

    console.log("[DELETE] Removed", deleteCount || 0, "existing assignments");

    // Small delay to ensure delete completes (helps with replication lag)
    await new Promise(resolve => setTimeout(resolve, 100));

    // Now insert the new assignments
    console.log("[INSERT] Inserting", rows.length, "new assignments for section:", section_id);
    console.log("[INSERT] Sample row:", rows[0]);

    const { error, data: insertedData } = await sb
      .from("shift_assignments")
      .insert(rows)
      .select();

    if (error) {
      console.error("[INSERT] error:", error);
      console.error("[INSERT] error details:", {
        message: error.message,
        details: error.details,
        hint: error.hint,
        code: error.code
      });
      console.error("[INSERT] Failed rows sample:", rows.slice(0, 3));

      // Provide more context in the error
      throw new Error("Failed to save shifts: " + (error.message || error.hint || error.details || 'Unknown error'));
    }

    console.log("[INSERT] Successfully inserted", insertedData?.length || rows.length, "assignments for section:", section_id);

    // Verify by reading back the week we just saved (reuse start/end from above)

    const { data: verify, error: verr } = await sb
      .from("shift_assignments")
      .select("employee_id, shift_id, work_date")
      .eq("tenant_id", window.currentTenantId)
      .eq("section_id", section_id)
      .gte("work_date", ymdLocal(start))
      .lt("work_date", ymdLocal(end));

    if (verr) {
      console.warn("[VERIFY] fetch error:", verr);
    } else {
      console.log("[VERIFY] fetched back", (verify?.length || 0), "rows for the week:");
      console.table(verify || []);
    }

    return {
      ok: true,
      upserted: rows.length,
      verify_count: verify?.length || 0,
      rows: verify || []
    };
  }



};

// ====== IP ADDRESS DETECTION UTILITY ======
/**
 * Gets the client's public IP address for audit logging
 * Uses ipify.org API with timeout to avoid blocking audit logs
 * @returns {Promise<string|null>} IP address or null if unable to retrieve
 */
async function getClientIP() {
  try {
    // Use AbortController for timeout (2 seconds max)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);

    const response = await fetch('https://api.ipify.org?format=json', {
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.warn('[getClientIP] API response not OK:', response.status);
      return null;
    }

    const data = await response.json();
    return data.ip || null;

  } catch (error) {
    // Don't log full error - this is expected to fail sometimes (offline, timeout, etc.)
    if (error.name === 'AbortError') {
      console.log('[getClientIP] Request timed out (2s limit exceeded)');
    } else {
      console.log('[getClientIP] Could not retrieve IP:', error.message);
    }
    return null;
  }
}

// Make globally available
window.getClientIP = getClientIP;

// ====== AUDIT LOGGING UTILITY ======
/**
 * Logs changes to the audit_logs table for compliance and debugging
 * Captures IP address and user agent for security and compliance
 * @param {string} tableName - Name of the table being audited (e.g., 'employees', 'shifts')
 * @param {string} recordId - UUID of the record that changed
 * @param {string} action - Type of action: 'CREATE', 'UPDATE', 'DELETE', or 'RESTORE'
 * @param {object|null} oldValues - Object containing old field values (null for CREATE)
 * @param {object|null} newValues - Object containing new field values (null for DELETE)
 * @param {string} description - Optional human-readable description of the change
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function logAuditChange(tableName, recordId, action, oldValues, newValues, description = null) {
  try {
    // Validate required parameters
    if (!tableName || !recordId || !action) {
      console.error('[logAuditChange] Missing required parameters:', { tableName, recordId, action });
      return { success: false, error: 'Missing required parameters' };
    }

    // Validate action type
    const validActions = ['CREATE', 'UPDATE', 'DELETE', 'RESTORE'];
    if (!validActions.includes(action)) {
      console.error('[logAuditChange] Invalid action type:', action);
      return { success: false, error: `Invalid action. Must be one of: ${validActions.join(', ')}` };
    }

    // Get current user and tenant IDs
    const userId = window.currentUserId;
    const tenantId = window.currentTenantId;

    if (!userId || !tenantId) {
      console.error('[logAuditChange] Missing user or tenant context:', { userId, tenantId });
      return { success: false, error: 'User or tenant context not available' };
    }

    // Get client information for compliance and security tracking
    console.log('[logAuditChange] Capturing client information...');

    // Attempt to get IP address (with timeout to avoid blocking)
    let ipAddress = null;
    try {
      ipAddress = await getClientIP();
      if (ipAddress) {
        console.log('[logAuditChange] Captured IP address:', ipAddress);
      } else {
        console.log('[logAuditChange] IP address not available');
      }
    } catch (ipError) {
      console.log('[logAuditChange] Failed to get IP:', ipError.message);
      // Continue anyway - IP is optional
    }

    // Get user agent from browser
    const userAgent = navigator.userAgent || null;
    if (userAgent) {
      console.log('[logAuditChange] Captured user agent:', userAgent.substring(0, 50) + '...');
    }

    // Prepare audit log entry
    const auditEntry = {
      tenant_id: tenantId,
      table_name: tableName,
      record_id: recordId,
      action: action,
      old_values: oldValues,
      new_values: newValues,
      changed_by: userId,
      changed_at: new Date().toISOString(),
      change_description: description,
      ip_address: ipAddress,
      user_agent: userAgent
    };

    // Insert into audit_logs table
    const { data, error } = await sb
      .from('audit_logs')
      .insert([auditEntry])
      .select();

    if (error) {
      // If audit_logs table doesn't exist, just log it as a warning and return success
      // This prevents blocking operations when audit logging is not set up
      if (error.code === 'PGRST205' && error.message.includes('audit_logs')) {
        console.warn('[logAuditChange] Audit logs table not found - skipping audit logging');
        return { success: true, warning: 'Audit logging skipped - table not found' };
      }
      console.error('[logAuditChange] Database error:', error);
      return { success: false, error: error.message };
    }

    console.log('[logAuditChange] Successfully logged:', {
      table: tableName,
      record: recordId,
      action: action,
      by: userId
    });

    return { success: true, data: data?.[0] };

  } catch (err) {
    console.error('[logAuditChange] Unexpected error:', err);
    return { success: false, error: err.message || 'Unknown error occurred' };
  }
}

// Make the function globally available
window.logAuditChange = logAuditChange;

// ====== EMPLOYEE RESTORE FUNCTION WITH AUDIT LOGGING ======
/**
 * Restores a soft-deleted employee with audit logging
 * @param {string} employeeId - UUID of the employee to restore
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function restoreEmployee(employeeId) {
  try {
    console.log('[restoreEmployee] Starting restore for employee:', employeeId);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can restore employees';
      console.error('[restoreEmployee]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[restoreEmployee]', error);
      return { success: false, error };
    }

    if (!employeeId) {
      const error = 'Invalid parameter: employeeId is required';
      console.error('[restoreEmployee]', error);
      return { success: false, error };
    }

    // 2. Fetch current employee data
    const { data: currentEmployee, error: fetchError } = await sb
      .from('employees')
      .select('*')
      .eq('id', employeeId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[restoreEmployee] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch employee: ${fetchError.message}` };
    }

    if (!currentEmployee) {
      return { success: false, error: 'Employee not found' };
    }

    console.log('[restoreEmployee] Current employee:', currentEmployee);

    // 3. Check if employee is already active
    if (currentEmployee.status === 'active' && !currentEmployee.deleted_at) {
      const error = 'Employee is already active';
      console.warn('[restoreEmployee]', error);
      return { success: false, error };
    }

    // 4. Update employee - restore to active status
    const now = new Date().toISOString();
    const updatePayload = {
      status: 'active',
      deleted_at: null,
      deleted_by: null,
      updated_at: now,
      updated_by: window.currentUserId
    };

    console.log('[restoreEmployee] Update payload:', updatePayload);

    const { data: restoredEmployee, error: updateError } = await sb
      .from('employees')
      .update(updatePayload)
      .eq('id', employeeId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[restoreEmployee] Update error:', updateError);
      return { success: false, error: `Failed to restore employee: ${updateError.message}` };
    }

    console.log('[restoreEmployee] Successfully restored employee:', restoredEmployee);

    // 5. Call logAuditChange() with action='RESTORE'
    const oldValues = {
      status: currentEmployee.status,
      deleted_at: currentEmployee.deleted_at,
      deleted_by: currentEmployee.deleted_by
    };

    const newValues = {
      status: 'active',
      deleted_at: null,
      deleted_by: null
    };

    const auditResult = await window.logAuditChange(
      'employees',
      employeeId,
      'RESTORE',
      oldValues,
      newValues,
      'Restored employee from inactive status'
    );

    if (!auditResult.success) {
      console.warn('[restoreEmployee] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 6. Return success with updated employee data
    return {
      success: true,
      data: restoredEmployee,
      message: 'Employee successfully restored to active status'
    };

  } catch (err) {
    // 7. Handle all errors with try/catch
    console.error('[restoreEmployee] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.restoreEmployee = restoreEmployee;

// ====== EMPLOYEE DELETE FUNCTION WITH VALIDATION AND AUDIT LOGGING ======
/**
 * Soft deletes an employee with validation checks and audit logging
 * @param {string} employeeId - UUID of the employee to delete
 * @param {string} reason - Optional reason for deletion
 * @returns {Promise<{success: boolean, data?: object, error?: string, hasBlockers?: boolean, futureShifts?: number, isSectionMaster?: boolean, sections?: array}>}
 */
async function deleteEmployee(employeeId, reason = null) {
  try {
    console.log('[deleteEmployee] Starting delete for employee:', employeeId);
    console.log('[deleteEmployee] Reason:', reason);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can delete employees';
      console.error('[deleteEmployee]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[deleteEmployee]', error);
      return { success: false, error };
    }

    if (!employeeId) {
      const error = 'Invalid parameter: employeeId is required';
      console.error('[deleteEmployee]', error);
      return { success: false, error };
    }

    // 2. Fetch current employee data
    const { data: currentEmployee, error: fetchError } = await sb
      .from('employees')
      .select('*')
      .eq('id', employeeId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[deleteEmployee] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch employee: ${fetchError.message}` };
    }

    if (!currentEmployee) {
      return { success: false, error: 'Employee not found' };
    }

    console.log('[deleteEmployee] Current employee:', currentEmployee);

    // 3. Check if employee is already inactive
    if (currentEmployee.status === 'inactive' || currentEmployee.deleted_at) {
      const error = 'Employee is already inactive';
      console.warn('[deleteEmployee]', error);
      return { success: false, error };
    }

    // 4. Check if employee has future shift assignments (work_date >= today)
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD format

    const { data: futureAssignments, error: assignmentError } = await sb
      .from('shift_assignments')
      .select('work_date', { count: 'exact', head: false })
      .eq('tenant_id', window.currentTenantId)
      .eq('employee_id', employeeId)
      .gte('work_date', today);

    if (assignmentError) {
      console.error('[deleteEmployee] Future assignments check error:', assignmentError);
      return { success: false, error: `Failed to check future assignments: ${assignmentError.message}` };
    }

    const futureShiftCount = futureAssignments?.length || 0;
    console.log('[deleteEmployee] Future shifts count:', futureShiftCount);

    if (futureShiftCount > 0) {
      const error = `Cannot delete employee with ${futureShiftCount} future shift assignment(s)`;
      console.warn('[deleteEmployee]', error);
      return {
        success: false,
        error,
        hasBlockers: true,
        futureShifts: futureShiftCount
      };
    }

    // 5. Check if employee is a section_master
    const { data: sectionMasterRecords, error: sectionMasterError } = await sb
      .from('section_masters')
      .select('section_id, sections(section_name)')
      .eq('tenant_id', window.currentTenantId)
      .eq('employee_id', employeeId);

    if (sectionMasterError) {
      console.error('[deleteEmployee] Section master check error:', sectionMasterError);
      return { success: false, error: `Failed to check section master status: ${sectionMasterError.message}` };
    }

    const isSectionMaster = sectionMasterRecords && sectionMasterRecords.length > 0;
    console.log('[deleteEmployee] Is section master:', isSectionMaster);

    if (isSectionMaster) {
      const sections = sectionMasterRecords.map(record => ({
        section_id: record.section_id,
        section_name: record.sections?.section_name || 'Unknown'
      }));

      const error = `Cannot delete employee who is a section master for ${sections.length} section(s)`;
      console.warn('[deleteEmployee]', error);
      return {
        success: false,
        error,
        hasBlockers: true,
        isSectionMaster: true,
        sections
      };
    }

    // 6. No blockers found - proceed with soft delete
    const now = new Date().toISOString();
    const updatePayload = {
      status: 'inactive',
      deleted_at: now,
      deleted_by: window.currentUserId,
      updated_at: now,
      updated_by: window.currentUserId
    };

    console.log('[deleteEmployee] Update payload:', updatePayload);

    const { data: deletedEmployee, error: updateError } = await sb
      .from('employees')
      .update(updatePayload)
      .eq('id', employeeId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[deleteEmployee] Update error:', updateError);
      return { success: false, error: `Failed to delete employee: ${updateError.message}` };
    }

    console.log('[deleteEmployee] Successfully deleted employee:', deletedEmployee);

    // 7. Call logAuditChange() with action='DELETE'
    const oldValues = {
      status: currentEmployee.status,
      deleted_at: currentEmployee.deleted_at,
      deleted_by: currentEmployee.deleted_by
    };

    const newValues = {
      status: 'inactive',
      deleted_at: now,
      deleted_by: window.currentUserId
    };

    const description = reason
      ? `Deleted employee: ${reason}`
      : 'Deleted employee (soft delete)';

    const auditResult = await window.logAuditChange(
      'employees',
      employeeId,
      'DELETE',
      oldValues,
      newValues,
      description
    );

    if (!auditResult.success) {
      console.warn('[deleteEmployee] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 8. Return success with updated employee data
    return {
      success: true,
      data: deletedEmployee,
      message: 'Employee successfully deleted (soft delete)'
    };

  } catch (err) {
    // 9. Handle all errors with try/catch
    console.error('[deleteEmployee] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.deleteEmployee = deleteEmployee;

// ====== CONFIRM DIALOG HELPER FUNCTION ======
/**
 * Shows a confirmation dialog using the reusable confirmation modal
 * @param {Object} options - Configuration object
 * @param {string} options.title - Dialog title
 * @param {string} options.message - Dialog message
 * @param {boolean} options.requireReason - Whether to show reason textarea (default: false)
 * @param {string} options.confirmText - Text for confirm button (default: "Confirm")
 * @param {string} options.confirmClass - CSS class for confirm button (default: "btn-danger")
 * @param {Function} options.onConfirm - Callback function when confirmed (receives reason as parameter)
 * @param {Function} options.onCancel - Optional callback function when cancelled
 * @returns {void}
 */
function showConfirmDialog(options) {
  const {
    title = 'Confirm Action',
    message = 'Are you sure you want to proceed?',
    requireReason = false,
    confirmText = 'Confirm',
    confirmClass = 'btn-danger',
    onConfirm = null,
    onCancel = null
  } = options;

  // Check if the modal exists in the DOM
  if (!document.getElementById('confirmationModal')) {
    console.error('[showConfirmDialog] Confirmation modal not found in DOM');
    return;
  }

  // Set modal title and message
  document.getElementById('confirmationTitle').textContent = title;
  document.getElementById('confirmationMessage').textContent = message;

  // Set confirm button text
  const confirmButton = document.getElementById('confirmButton');
  confirmButton.textContent = confirmText;

  // Update confirm button class
  confirmButton.className = `btn ${confirmClass}`;
  if (confirmClass === 'btn-danger') {
    confirmButton.style.background = '#dc3545';
    confirmButton.style.borderColor = '#dc3545';
    confirmButton.style.color = 'white';
  }

  // Show/hide reason textarea based on requireReason
  const reasonContainer = document.getElementById('confirmationReasonContainer');
  if (requireReason) {
    reasonContainer.style.display = 'block';
    document.getElementById('confirmationReason').value = ''; // Clear previous value
  } else {
    reasonContainer.style.display = 'none';
  }

  // Remove any existing event listeners by cloning and replacing the button
  const newConfirmButton = confirmButton.cloneNode(true);
  confirmButton.parentNode.replaceChild(newConfirmButton, confirmButton);

  // Attach onConfirm handler to confirm button
  newConfirmButton.addEventListener('click', function () {
    const reason = document.getElementById('confirmationReason').value.trim();

    if (onConfirm && typeof onConfirm === 'function') {
      onConfirm(reason || null);
    }

    // Close modal
    document.getElementById('confirmationModal').style.display = 'none';
    document.getElementById('confirmationReason').value = ''; // Clear reason
  });

  // Attach onCancel handler to cancel button
  const cancelButtons = document.querySelectorAll('#confirmationModal .btn-secondary');
  cancelButtons.forEach(btn => {
    const newCancelButton = btn.cloneNode(true);
    btn.parentNode.replaceChild(newCancelButton, btn);

    newCancelButton.addEventListener('click', function () {
      if (onCancel && typeof onCancel === 'function') {
        onCancel();
      }

      // Close modal
      document.getElementById('confirmationModal').style.display = 'none';
      document.getElementById('confirmationReason').value = ''; // Clear reason
    });
  });

  // Show the modal
  document.getElementById('confirmationModal').style.display = 'block';
}

// Make the function globally available
window.showConfirmDialog = showConfirmDialog;

// ====== CONFIRM DELETE EMPLOYEE WITH BLOCKER DETECTION ======
/**
 * Shows confirmation dialog for deleting employee with blocker detection
 * Handles future shifts and section master blockers
 * @param {string} employeeId - UUID of the employee to delete
 * @returns {Promise<void>}
 */
async function confirmDeleteEmployee(employeeId) {
  try {
    console.log('[confirmDeleteEmployee] Starting confirmation for employee:', employeeId);

    // 1. Fetch employee data to show name in dialog
    const { data: employee, error: fetchError } = await sb
      .from('employees')
      .select('id, employee_code, full_name')
      .eq('id', employeeId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[confirmDeleteEmployee] Error fetching employee:', fetchError);
      alert('Failed to load employee data: ' + fetchError.message);
      return;
    }

    if (!employee) {
      alert('Employee not found');
      return;
    }

    console.log('[confirmDeleteEmployee] Employee:', employee);

    // 2. Call window.deleteEmployee with null reason to check for blockers
    const checkResult = await window.deleteEmployee(employeeId, null);

    console.log('[confirmDeleteEmployee] Check result:', checkResult);

    // 3. Handle response based on blockers
    if (checkResult.hasBlockers) {
      // a. If futureShifts > 0
      if (checkResult.futureShifts && checkResult.futureShifts > 0) {
        const shiftsCount = checkResult.futureShifts;
        const shiftsWord = shiftsCount === 1 ? 'shift' : 'shifts';

        window.showConfirmDialog({
          title: 'Cannot Deactivate Employee',
          message: `Cannot deactivate ${employee.full_name}. This employee has ${shiftsCount} future ${shiftsWord} assigned. You must either remove the shift assignments manually first, or click below to automatically remove all future shifts and deactivate the employee.`,
          requireReason: true,
          confirmText: 'Remove Shifts & Deactivate',
          confirmClass: 'btn-danger',
          onConfirm: async (reason) => {
            console.log('[confirmDeleteEmployee] User chose to remove shifts and deactivate');
            // Call deleteEmployeeWithShifts function
            const result = await window.deleteEmployeeWithShifts(employeeId, reason);

            if (result.success) {
              alert(`Employee ${employee.full_name} deactivated successfully. ${shiftsCount} future ${shiftsWord} removed.`);
              // Refresh employee list if function exists
              if (window.refreshEmployeeList) {
                window.refreshEmployeeList();
              }
            } else {
              alert('Failed to deactivate employee: ' + result.error);
            }
          }
        });
        return;
      }

      // b. If isSectionMaster
      if (checkResult.isSectionMaster) {
        const sections = checkResult.sections || [];
        const sectionNames = sections.map(s => s.section_name || 'Unknown').join(', ');
        const sectionWord = sections.length === 1 ? 'section' : 'sections';

        window.showConfirmDialog({
          title: 'Cannot Deactivate Employee',
          message: `Cannot deactivate ${employee.full_name}. This employee is a Section Master for the following ${sectionWord}: ${sectionNames}. You must remove the Section Master assignment first before deactivating this employee.`,
          requireReason: false,
          confirmText: 'OK',
          confirmClass: 'btn-secondary',
          onConfirm: () => {
            // Just close the dialog, no action needed
            console.log('[confirmDeleteEmployee] User acknowledged section master blocker');
          }
        });
        return;
      }

      // If we get here, there's some other blocker
      alert('Cannot deactivate employee: ' + checkResult.error);
      return;
    }

    // 4. If no blockers, show normal confirmation dialog with reason textarea
    window.showConfirmDialog({
      title: 'Deactivate Employee',
      message: `Are you sure you want to deactivate ${employee.full_name} (${employee.employee_code})? This will mark the employee as inactive and they will no longer appear in active employee lists.`,
      requireReason: true,
      confirmText: 'Deactivate',
      confirmClass: 'btn-danger',
      onConfirm: async (reason) => {
        console.log('[confirmDeleteEmployee] User confirmed deactivation with reason:', reason);

        // Call window.deleteEmployee with the reason
        const result = await window.deleteEmployee(employeeId, reason);

        if (result.success) {
          alert(`Employee ${employee.full_name} deactivated successfully`);

          // Refresh employee list if function exists
          if (window.refreshEmployeeList) {
            window.refreshEmployeeList();
          }
        } else {
          alert('Failed to deactivate employee: ' + result.error);
        }
      }
    });

  } catch (err) {
    console.error('[confirmDeleteEmployee] Unexpected error:', err);
    alert('An unexpected error occurred: ' + err.message);
  }
}

// Make the function globally available
window.confirmDeleteEmployee = confirmDeleteEmployee;

// ====== DELETE EMPLOYEE WITH FUTURE SHIFTS REMOVAL ======
/**
 * Deletes all future shift assignments for an employee and then deactivates the employee
 * Logs both actions to audit_logs
 * @param {string} employeeId - UUID of the employee to delete
 * @param {string} reason - Optional reason for deletion
 * @returns {Promise<{success: boolean, data?: object, error?: string, shiftsDeleted?: number}>}
 */
async function deleteEmployeeWithShifts(employeeId, reason = null) {
  try {
    console.log('[deleteEmployeeWithShifts] Starting process for employee:', employeeId);
    console.log('[deleteEmployeeWithShifts] Reason:', reason);

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[deleteEmployeeWithShifts]', error);
      return { success: false, error };
    }

    if (!employeeId) {
      const error = 'Invalid parameter: employeeId is required';
      console.error('[deleteEmployeeWithShifts]', error);
      return { success: false, error };
    }

    // Get today's date in YYYY-MM-DD format for comparison
    const today = new Date().toISOString().split('T')[0];

    // 1. Fetch all future shift assignments to log them before deletion
    const { data: futureAssignments, error: fetchError } = await sb
      .from('shift_assignments')
      .select('*')
      .eq('employee_id', employeeId)
      .eq('tenant_id', window.currentTenantId)
      .gte('work_date', today);

    if (fetchError) {
      console.error('[deleteEmployeeWithShifts] Error fetching future assignments:', fetchError);
      return { success: false, error: fetchError.message };
    }

    const shiftsCount = futureAssignments?.length || 0;
    console.log('[deleteEmployeeWithShifts] Found', shiftsCount, 'future shift assignments to delete');

    // 2. Delete all future shift_assignments for this employee
    if (shiftsCount > 0) {
      const { error: deleteError } = await sb
        .from('shift_assignments')
        .delete()
        .eq('employee_id', employeeId)
        .eq('tenant_id', window.currentTenantId)
        .gte('work_date', today);

      if (deleteError) {
        console.error('[deleteEmployeeWithShifts] Error deleting shift assignments:', deleteError);
        return { success: false, error: 'Failed to delete shift assignments: ' + deleteError.message };
      }

      console.log('[deleteEmployeeWithShifts] Successfully deleted', shiftsCount, 'future shift assignments');

      // 3. Log the shift deletions to audit_logs (one entry for all deletions)
      const shiftDeletionAudit = await window.logAuditChange(
        'shift_assignments',
        employeeId, // Using employee_id as record_id since we're deleting multiple assignments
        'DELETE',
        { shift_assignments: futureAssignments },
        null,
        `Removed ${shiftsCount} future shift assignment(s) before deactivating employee. Reason: ${reason || 'Not specified'}`
      );

      if (!shiftDeletionAudit.success) {
        console.warn('[deleteEmployeeWithShifts] Failed to log shift deletions to audit:', shiftDeletionAudit.error);
      }
    }

    // 4. Call window.deleteEmployee to deactivate the employee
    // This will also create its own audit log entry
    const deleteResult = await window.deleteEmployee(employeeId, reason);

    if (!deleteResult.success) {
      console.error('[deleteEmployeeWithShifts] Failed to delete employee:', deleteResult.error);
      return {
        success: false,
        error: deleteResult.error,
        shiftsDeleted: shiftsCount // Still return how many shifts were deleted
      };
    }

    console.log('[deleteEmployeeWithShifts] Successfully deleted employee after removing shifts');

    // 5. Return success with details
    return {
      success: true,
      data: deleteResult.data,
      shiftsDeleted: shiftsCount,
      message: `Employee deactivated successfully. ${shiftsCount} future shift assignment(s) removed.`
    };

  } catch (err) {
    console.error('[deleteEmployeeWithShifts] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.deleteEmployeeWithShifts = deleteEmployeeWithShifts;

// ====== STORE UPDATE FUNCTION WITH AUDIT LOGGING ======
/**
 * Creates a new store record with validation and audit logging
 * @param {object} storeData - Object containing store fields
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function createStore(storeData) {
  try {
    console.log('[createStore] Starting creation with data:', storeData);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can create stores';
      console.error('[createStore]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[createStore]', error);
      return { success: false, error };
    }

    if (!storeData || typeof storeData !== 'object') {
      const error = 'Invalid parameters: storeData object is required';
      console.error('[createStore]', error);
      return { success: false, error };
    }

    // 2. Validate required fields
    if (!storeData.store_code || !storeData.store_code.trim()) {
      return { success: false, error: 'Store code is required' };
    }

    // 3. Check if store code already exists
    const { data: existingStore, error: checkError } = await sb
      .from('stores')
      .select('id, store_code')
      .eq('tenant_id', window.currentTenantId)
      .eq('store_code', storeData.store_code)
      .maybeSingle();

    if (checkError) {
      console.error('[createStore] Check error:', checkError);
      return { success: false, error: `Failed to check existing store: ${checkError.message}` };
    }

    if (existingStore) {
      return { success: false, error: `Store code '${storeData.store_code}' already exists` };
    }

    // 4. Build insert payload
    const insertPayload = {
      tenant_id: window.currentTenantId,
      store_code: storeData.store_code.trim(),
      store_address: storeData.store_address?.trim() || null,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      updated_by: window.currentUserId
    };

    console.log('[createStore] Insert payload:', insertPayload);

    // 5. Insert store record
    const { data: newStore, error: insertError } = await sb
      .from('stores')
      .insert([insertPayload])
      .select()
      .single();

    if (insertError) {
      console.error('[createStore] Insert error:', insertError);
      return { success: false, error: `Failed to create store: ${insertError.message}` };
    }

    console.log('[createStore] Successfully created store:', newStore);

    // 6. Log audit change for CREATE action
    const auditResult = await window.logAuditChange(
      'stores',
      newStore.id,
      'CREATE',
      null,
      insertPayload,
      `Created store: ${storeData.store_code}`
    );

    if (!auditResult.success) {
      console.warn('[createStore] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 7. Return success with created store data
    return {
      success: true,
      data: newStore,
      message: 'Store created successfully'
    };

  } catch (err) {
    console.error('[createStore] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.createStore = createStore;

/**
 * Updates a store record with validation and audit logging
 * @param {string} storeId - UUID of the store to update
 * @param {object} updates - Object containing fields to update
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function updateStore(storeId, updates) {
  try {
    console.log('[updateStore] Starting update for store:', storeId);
    console.log('[updateStore] Updates:', updates);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can update stores';
      console.error('[updateStore]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[updateStore]', error);
      return { success: false, error };
    }

    if (!storeId || !updates || typeof updates !== 'object') {
      const error = 'Invalid parameters: storeId and updates object are required';
      console.error('[updateStore]', error);
      return { success: false, error };
    }

    // 2. Fetch current store data from database
    const { data: currentStore, error: fetchError } = await sb
      .from('stores')
      .select('*')
      .eq('id', storeId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[updateStore] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch store: ${fetchError.message}` };
    }

    if (!currentStore) {
      return { success: false, error: 'Store not found' };
    }

    console.log('[updateStore] Current store data:', currentStore);

    // 3. Validate that store_code cannot be changed (immutable field)
    if (updates.store_code !== undefined && updates.store_code !== currentStore.store_code) {
      const error = 'Store code cannot be changed after creation. This field is immutable.';
      console.error('[updateStore]', error);
      return { success: false, error };
    }

    // 4. Calculate which fields actually changed (compare old vs new)
    const changedFields = {};
    const oldValues = {};
    const newValues = {};

    for (const [key, newValue] of Object.entries(updates)) {
      // Skip internal fields
      if (['id', 'tenant_id', 'created_at', 'updated_at', 'updated_by', 'deleted_at', 'deleted_by'].includes(key)) {
        continue;
      }

      const oldValue = currentStore[key];

      // Compare values (handle null/undefined equality)
      const isDifferent = oldValue !== newValue &&
        !(oldValue == null && newValue == null);

      if (isDifferent) {
        changedFields[key] = newValue;
        oldValues[key] = oldValue;
        newValues[key] = newValue;
      }
    }

    console.log('[updateStore] Changed fields:', changedFields);

    // 5. If no fields changed, return early with message
    if (Object.keys(changedFields).length === 0) {
      console.log('[updateStore] No changes detected');
      return {
        success: true,
        message: 'No changes detected',
        data: currentStore
      };
    }

    // 6. Update the store record with changed fields plus updated_at and updated_by
    const updatePayload = {
      ...changedFields,
      updated_at: new Date().toISOString(),
      updated_by: window.currentUserId
    };

    console.log('[updateStore] Update payload:', updatePayload);

    const { data: updatedStore, error: updateError } = await sb
      .from('stores')
      .update(updatePayload)
      .eq('id', storeId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[updateStore] Update error:', updateError);
      return { success: false, error: `Failed to update store: ${updateError.message}` };
    }

    console.log('[updateStore] Successfully updated store:', updatedStore);

    // 6. Call logAuditChange() with old and new values (only changed fields)
    const auditResult = await window.logAuditChange(
      'stores',
      storeId,
      'UPDATE',
      oldValues,
      newValues,
      `Updated store: ${Object.keys(changedFields).join(', ')}`
    );

    if (!auditResult.success) {
      console.warn('[updateStore] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 7. Return the updated store data
    return {
      success: true,
      data: updatedStore,
      message: `Successfully updated ${Object.keys(changedFields).length} field(s)`
    };

  } catch (err) {
    console.error('[updateStore] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.updateStore = updateStore;

// ====== STORE DELETE FUNCTION WITH VALIDATION AND AUDIT LOGGING ======
/**
 * Soft deletes a store with validation checks and audit logging
 * @param {string} storeId - UUID of the store to delete
 * @param {string} reason - Optional reason for deletion
 * @returns {Promise<{success: boolean, data?: object, error?: string, hasBlockers?: boolean, activeSections?: number}>}
 */
async function deleteStore(storeId, reason = null) {
  try {
    console.log('[deleteStore] Starting delete for store:', storeId);
    console.log('[deleteStore] Reason:', reason);

    // 1. Validate that user is SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || currentRole !== 'SUPERADMIN') {
      const error = 'Unauthorized: Only SUPERADMIN can delete stores';
      console.error('[deleteStore]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[deleteStore]', error);
      return { success: false, error };
    }

    if (!storeId) {
      const error = 'Invalid parameter: storeId is required';
      console.error('[deleteStore]', error);
      return { success: false, error };
    }

    // 2. Fetch current store data
    const { data: currentStore, error: fetchError } = await sb
      .from('stores')
      .select('*')
      .eq('id', storeId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[deleteStore] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch store: ${fetchError.message}` };
    }

    if (!currentStore) {
      return { success: false, error: 'Store not found' };
    }

    console.log('[deleteStore] Current store:', currentStore);

    // 3. Check if store is already inactive
    if (currentStore.deleted_at) {
      const error = 'Store is already inactive';
      console.warn('[deleteStore]', error);
      return { success: false, error };
    }

    // 4. Check for active sections in this store
    const { data: activeSections, error: sectionsError } = await sb
      .from('sections')
      .select('id', { count: 'exact', head: false })
      .eq('tenant_id', window.currentTenantId)
      .eq('store_id', storeId)
      .is('deleted_at', null);

    if (sectionsError) {
      console.error('[deleteStore] Active sections check error:', sectionsError);
      return { success: false, error: `Failed to check active sections: ${sectionsError.message}` };
    }

    const activeSectionCount = activeSections?.length || 0;
    console.log('[deleteStore] Active sections count:', activeSectionCount);

    if (activeSectionCount > 0) {
      const error = `Cannot delete store with ${activeSectionCount} active section(s)`;
      console.warn('[deleteStore]', error);
      return {
        success: false,
        error,
        hasBlockers: true,
        activeSections: activeSectionCount
      };
    }

    // 5. No blockers found - proceed with soft delete
    const now = new Date().toISOString();
    const updatePayload = {
      deleted_at: now,
      deleted_by: window.currentUserId,
      updated_at: now,
      updated_by: window.currentUserId
    };

    console.log('[deleteStore] Update payload:', updatePayload);

    const { data: deletedStore, error: updateError } = await sb
      .from('stores')
      .update(updatePayload)
      .eq('id', storeId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[deleteStore] Update error:', updateError);
      return { success: false, error: `Failed to delete store: ${updateError.message}` };
    }

    console.log('[deleteStore] Successfully deleted store:', deletedStore);

    // 6. Call logAuditChange() with action='DELETE'
    const oldValues = {
      deleted_at: currentStore.deleted_at,
      deleted_by: currentStore.deleted_by
    };

    const newValues = {
      deleted_at: now,
      deleted_by: window.currentUserId
    };

    const description = reason
      ? `Deleted store: ${reason}`
      : 'Deleted store (soft delete)';

    const auditResult = await window.logAuditChange(
      'stores',
      storeId,
      'DELETE',
      oldValues,
      newValues,
      description
    );

    if (!auditResult.success) {
      console.warn('[deleteStore] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 7. Return success with updated store data
    return {
      success: true,
      data: deletedStore,
      message: 'Store successfully deleted (soft delete)'
    };

  } catch (err) {
    console.error('[deleteStore] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.deleteStore = deleteStore;

// ====== STORE RESTORE FUNCTION WITH AUDIT LOGGING ======
/**
 * Restores a soft-deleted store with audit logging
 * @param {string} storeId - UUID of the store to restore
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function restoreStore(storeId) {
  try {
    console.log('[restoreStore] Starting restore for store:', storeId);

    // 1. Validate that user is SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || currentRole !== 'SUPERADMIN') {
      const error = 'Unauthorized: Only SUPERADMIN can restore stores';
      console.error('[restoreStore]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[restoreStore]', error);
      return { success: false, error };
    }

    if (!storeId) {
      const error = 'Invalid parameter: storeId is required';
      console.error('[restoreStore]', error);
      return { success: false, error };
    }

    // 2. Fetch current store data
    const { data: currentStore, error: fetchError } = await sb
      .from('stores')
      .select('*')
      .eq('id', storeId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[restoreStore] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch store: ${fetchError.message}` };
    }

    if (!currentStore) {
      return { success: false, error: 'Store not found' };
    }

    console.log('[restoreStore] Current store:', currentStore);

    // 3. Check if store is already active
    if (!currentStore.deleted_at) {
      const error = 'Store is already active';
      console.warn('[restoreStore]', error);
      return { success: false, error };
    }

    // 4. Update store - restore to active status
    const now = new Date().toISOString();
    const updatePayload = {
      deleted_at: null,
      deleted_by: null,
      updated_at: now,
      updated_by: window.currentUserId
    };

    console.log('[restoreStore] Update payload:', updatePayload);

    const { data: restoredStore, error: updateError } = await sb
      .from('stores')
      .update(updatePayload)
      .eq('id', storeId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[restoreStore] Update error:', updateError);
      return { success: false, error: `Failed to restore store: ${updateError.message}` };
    }

    console.log('[restoreStore] Successfully restored store:', restoredStore);

    // 5. Call logAuditChange() with action='RESTORE'
    const oldValues = {
      deleted_at: currentStore.deleted_at,
      deleted_by: currentStore.deleted_by
    };

    const newValues = {
      deleted_at: null,
      deleted_by: null
    };

    const auditResult = await window.logAuditChange(
      'stores',
      storeId,
      'RESTORE',
      oldValues,
      newValues,
      'Restored store from inactive status'
    );

    if (!auditResult.success) {
      console.warn('[restoreStore] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 6. Return success with updated store data
    return {
      success: true,
      data: restoredStore,
      message: 'Store successfully restored to active status'
    };

  } catch (err) {
    console.error('[restoreStore] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.restoreStore = restoreStore;

// ====== SECTION CREATE FUNCTION WITH AUDIT LOGGING ======
/**
 * Creates a new section record with validation and audit logging
 * @param {object} sectionData - Object containing section fields
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function createSection(sectionData) {
  try {
    console.log('[createSection] Starting creation with data:', sectionData);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can create sections';
      console.error('[createSection]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[createSection]', error);
      return { success: false, error };
    }

    if (!sectionData || typeof sectionData !== 'object') {
      const error = 'Invalid parameters: sectionData object is required';
      console.error('[createSection]', error);
      return { success: false, error };
    }

    // 2. Validate required fields
    if (!sectionData.section_code || !sectionData.section_code.trim()) {
      return { success: false, error: 'Section code is required' };
    }

    if (!sectionData.store_id) {
      return { success: false, error: 'Store is required' };
    }

    // 3. Check if section code already exists
    const { data: existingSection, error: checkError } = await sb
      .from('sections')
      .select('id, section_code')
      .eq('tenant_id', window.currentTenantId)
      .eq('section_code', sectionData.section_code)
      .maybeSingle();

    if (checkError) {
      console.error('[createSection] Check error:', checkError);
      return { success: false, error: `Failed to check existing section: ${checkError.message}` };
    }

    if (existingSection) {
      return { success: false, error: `Section code '${sectionData.section_code}' already exists` };
    }

    // 4. Build insert payload
    const insertPayload = {
      tenant_id: window.currentTenantId,
      section_code: sectionData.section_code.trim(),
      section_name: sectionData.section_name?.trim() || null,
      store_id: sectionData.store_id,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      updated_by: window.currentUserId
    };

    console.log('[createSection] Insert payload:', insertPayload);

    // 5. Insert section record
    const { data: newSection, error: insertError } = await sb
      .from('sections')
      .insert([insertPayload])
      .select()
      .single();

    if (insertError) {
      console.error('[createSection] Insert error:', insertError);
      return { success: false, error: `Failed to create section: ${insertError.message}` };
    }

    console.log('[createSection] Successfully created section:', newSection);

    // 6. Log audit change for CREATE action
    const auditResult = await window.logAuditChange(
      'sections',
      newSection.id,
      'CREATE',
      null,
      insertPayload,
      `Created section: ${sectionData.section_code}${sectionData.section_name ? ' - ' + sectionData.section_name : ''}`
    );

    if (!auditResult.success) {
      console.warn('[createSection] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 7. Return success with created section data
    return {
      success: true,
      data: newSection,
      message: 'Section created successfully'
    };

  } catch (err) {
    console.error('[createSection] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.createSection = createSection;

// ====== SECTION UPDATE FUNCTION WITH AUDIT LOGGING ======
/**
 * Updates a section record with validation and audit logging
 * @param {string} sectionId - UUID of the section to update
 * @param {object} updates - Object containing fields to update
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function updateSection(sectionId, updates) {
  try {
    console.log('[updateSection] Starting update for section:', sectionId);
    console.log('[updateSection] Updates:', updates);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can update sections';
      console.error('[updateSection]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[updateSection]', error);
      return { success: false, error };
    }

    if (!sectionId || !updates || typeof updates !== 'object') {
      const error = 'Invalid parameters: sectionId and updates object are required';
      console.error('[updateSection]', error);
      return { success: false, error };
    }

    // 2. Fetch current section data from database
    const { data: currentSection, error: fetchError } = await sb
      .from('sections')
      .select('*')
      .eq('id', sectionId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[updateSection] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch section: ${fetchError.message}` };
    }

    if (!currentSection) {
      return { success: false, error: 'Section not found' };
    }

    console.log('[updateSection] Current section data:', currentSection);

    // 3. Validate that section_code cannot be changed (immutable field)
    if (updates.section_code !== undefined && updates.section_code !== currentSection.section_code) {
      const error = 'Section code cannot be changed after creation. This field is immutable.';
      console.error('[updateSection]', error);
      return { success: false, error };
    }

    // 4. Calculate which fields actually changed (compare old vs new)
    const changedFields = {};
    const oldValues = {};
    const newValues = {};

    for (const [key, newValue] of Object.entries(updates)) {
      // Skip internal fields
      if (['id', 'tenant_id', 'created_at', 'updated_at', 'updated_by', 'deleted_at', 'deleted_by'].includes(key)) {
        continue;
      }

      const oldValue = currentSection[key];

      // Compare values (handle null/undefined equality)
      const isDifferent = oldValue !== newValue &&
        !(oldValue == null && newValue == null);

      if (isDifferent) {
        changedFields[key] = newValue;
        oldValues[key] = oldValue;
        newValues[key] = newValue;
      }
    }

    console.log('[updateSection] Changed fields:', changedFields);

    // 5. If no fields changed, return early with message
    if (Object.keys(changedFields).length === 0) {
      console.log('[updateSection] No changes detected');
      return {
        success: true,
        message: 'No changes detected',
        data: currentSection
      };
    }

    // 6. Update the section record with changed fields plus updated_at and updated_by
    const updatePayload = {
      ...changedFields,
      updated_at: new Date().toISOString(),
      updated_by: window.currentUserId
    };

    console.log('[updateSection] Update payload:', updatePayload);

    const { data: updatedSection, error: updateError } = await sb
      .from('sections')
      .update(updatePayload)
      .eq('id', sectionId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[updateSection] Update error:', updateError);
      return { success: false, error: `Failed to update section: ${updateError.message}` };
    }

    console.log('[updateSection] Successfully updated section:', updatedSection);

    // 6. Call logAuditChange() with old and new values (only changed fields)
    const auditResult = await window.logAuditChange(
      'sections',
      sectionId,
      'UPDATE',
      oldValues,
      newValues,
      `Updated section: ${Object.keys(changedFields).join(', ')}`
    );

    if (!auditResult.success) {
      console.warn('[updateSection] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 7. Return the updated section data
    return {
      success: true,
      data: updatedSection,
      message: `Successfully updated ${Object.keys(changedFields).length} field(s)`
    };

  } catch (err) {
    console.error('[updateSection] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.updateSection = updateSection;

// ====== SECTION DELETE FUNCTION WITH VALIDATION AND AUDIT LOGGING ======
/**
 * Soft deletes a section with validation checks and audit logging
 * @param {string} sectionId - UUID of the section to delete
 * @param {string} reason - Optional reason for deletion
 * @returns {Promise<{success: boolean, data?: object, error?: string, hasBlockers?: boolean, activeEmployees?: number, sectionMasters?: number}>}
 */
async function deleteSection(sectionId, reason = null) {
  try {
    console.log('[deleteSection] Starting delete for section:', sectionId);
    console.log('[deleteSection] Reason:', reason);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can delete sections';
      console.error('[deleteSection]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[deleteSection]', error);
      return { success: false, error };
    }

    if (!sectionId) {
      const error = 'Invalid parameter: sectionId is required';
      console.error('[deleteSection]', error);
      return { success: false, error };
    }

    // 2. Fetch current section data
    const { data: currentSection, error: fetchError } = await sb
      .from('sections')
      .select('*')
      .eq('id', sectionId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[deleteSection] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch section: ${fetchError.message}` };
    }

    if (!currentSection) {
      return { success: false, error: 'Section not found' };
    }

    console.log('[deleteSection] Current section:', currentSection);

    // 3. Check if section is already inactive
    if (currentSection.deleted_at) {
      const error = 'Section is already inactive';
      console.warn('[deleteSection]', error);
      return { success: false, error };
    }

    // 4. Check for active employees in this section
    const { data: activeEmployees, error: employeesError } = await sb
      .from('employees')
      .select('id', { count: 'exact', head: false })
      .eq('tenant_id', window.currentTenantId)
      .eq('section_id', sectionId)
      .eq('status', 'active')
      .is('deleted_at', null);

    if (employeesError) {
      console.error('[deleteSection] Active employees check error:', employeesError);
      return { success: false, error: `Failed to check active employees: ${employeesError.message}` };
    }

    const activeEmployeeCount = activeEmployees?.length || 0;
    console.log('[deleteSection] Active employees count:', activeEmployeeCount);

    // 5. Check for section_masters for this section
    const { data: sectionMasters, error: mastersError } = await sb
      .from('section_masters')
      .select('id', { count: 'exact', head: false })
      .eq('tenant_id', window.currentTenantId)
      .eq('section_id', sectionId);

    if (mastersError) {
      console.error('[deleteSection] Section masters check error:', mastersError);
      return { success: false, error: `Failed to check section masters: ${mastersError.message}` };
    }

    const sectionMasterCount = sectionMasters?.length || 0;
    console.log('[deleteSection] Section masters count:', sectionMasterCount);

    // Check if there are any blockers
    if (activeEmployeeCount > 0 || sectionMasterCount > 0) {
      const errors = [];
      if (activeEmployeeCount > 0) {
        errors.push(`${activeEmployeeCount} active employee(s)`);
      }
      if (sectionMasterCount > 0) {
        errors.push(`${sectionMasterCount} section master(s)`);
      }

      const error = `Cannot delete section with ${errors.join(' and ')}`;
      console.warn('[deleteSection]', error);
      return {
        success: false,
        error,
        hasBlockers: true,
        activeEmployees: activeEmployeeCount,
        sectionMasters: sectionMasterCount
      };
    }

    // 6. No blockers found - proceed with soft delete
    const now = new Date().toISOString();
    const updatePayload = {
      deleted_at: now,
      deleted_by: window.currentUserId,
      updated_at: now,
      updated_by: window.currentUserId
    };

    console.log('[deleteSection] Update payload:', updatePayload);

    const { data: deletedSection, error: updateError } = await sb
      .from('sections')
      .update(updatePayload)
      .eq('id', sectionId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[deleteSection] Update error:', updateError);
      return { success: false, error: `Failed to delete section: ${updateError.message}` };
    }

    console.log('[deleteSection] Successfully deleted section:', deletedSection);

    // 7. Call logAuditChange() with action='DELETE'
    const oldValues = {
      deleted_at: currentSection.deleted_at,
      deleted_by: currentSection.deleted_by
    };

    const newValues = {
      deleted_at: now,
      deleted_by: window.currentUserId
    };

    const description = reason
      ? `Deleted section: ${reason}`
      : 'Deleted section (soft delete)';

    const auditResult = await window.logAuditChange(
      'sections',
      sectionId,
      'DELETE',
      oldValues,
      newValues,
      description
    );

    if (!auditResult.success) {
      console.warn('[deleteSection] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 8. Return success with updated section data
    return {
      success: true,
      data: deletedSection,
      message: 'Section successfully deleted (soft delete)'
    };

  } catch (err) {
    console.error('[deleteSection] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.deleteSection = deleteSection;

// ====== SECTION RESTORE FUNCTION WITH AUDIT LOGGING ======
/**
 * Restores a soft-deleted section with audit logging
 * @param {string} sectionId - UUID of the section to restore
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function restoreSection(sectionId) {
  try {
    console.log('[restoreSection] Starting restore for section:', sectionId);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can restore sections';
      console.error('[restoreSection]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[restoreSection]', error);
      return { success: false, error };
    }

    if (!sectionId) {
      const error = 'Invalid parameter: sectionId is required';
      console.error('[restoreSection]', error);
      return { success: false, error };
    }

    // 2. Fetch current section data
    const { data: currentSection, error: fetchError } = await sb
      .from('sections')
      .select('*')
      .eq('id', sectionId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[restoreSection] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch section: ${fetchError.message}` };
    }

    if (!currentSection) {
      return { success: false, error: 'Section not found' };
    }

    console.log('[restoreSection] Current section:', currentSection);

    // 3. Check if section is already active
    if (!currentSection.deleted_at) {
      const error = 'Section is already active';
      console.warn('[restoreSection]', error);
      return { success: false, error };
    }

    // 4. Update section - restore to active status
    const now = new Date().toISOString();
    const updatePayload = {
      deleted_at: null,
      deleted_by: null,
      updated_at: now,
      updated_by: window.currentUserId
    };

    console.log('[restoreSection] Update payload:', updatePayload);

    const { data: restoredSection, error: updateError } = await sb
      .from('sections')
      .update(updatePayload)
      .eq('id', sectionId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[restoreSection] Update error:', updateError);
      return { success: false, error: `Failed to restore section: ${updateError.message}` };
    }

    console.log('[restoreSection] Successfully restored section:', restoredSection);

    // 5. Call logAuditChange() with action='RESTORE'
    const oldValues = {
      deleted_at: currentSection.deleted_at,
      deleted_by: currentSection.deleted_by
    };

    const newValues = {
      deleted_at: null,
      deleted_by: null
    };

    const auditResult = await window.logAuditChange(
      'sections',
      sectionId,
      'RESTORE',
      oldValues,
      newValues,
      'Restored section from inactive status'
    );

    if (!auditResult.success) {
      console.warn('[restoreSection] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 6. Return success with updated section data
    return {
      success: true,
      data: restoredSection,
      message: 'Section successfully restored to active status'
    };

  } catch (err) {
    console.error('[restoreSection] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.restoreSection = restoreSection;

// ====== SHIFT CREATE FUNCTION WITH AUDIT LOGGING ======
/**
 * Creates a new shift record with validation and audit logging
 * @param {object} shiftData - Object containing shift fields
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function createShift(shiftData) {
  try {
    console.log('[createShift] Starting creation with data:', shiftData);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can create shifts';
      console.error('[createShift]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[createShift]', error);
      return { success: false, error };
    }

    if (!shiftData || typeof shiftData !== 'object') {
      const error = 'Invalid parameters: shiftData object is required';
      console.error('[createShift]', error);
      return { success: false, error };
    }

    // 2. Validate required fields
    if (!shiftData.shift_code || !shiftData.shift_code.trim()) {
      return { success: false, error: 'Shift code is required' };
    }

    if (!shiftData.section_id) {
      return { success: false, error: 'Section is required' };
    }

    if (!shiftData.from_time) {
      return { success: false, error: 'From time is required' };
    }

    if (!shiftData.to_time) {
      return { success: false, error: 'To time is required' };
    }

    // 3. Validate time range (to_time must be after from_time)
    if (shiftData.from_time && shiftData.to_time) {
      const fromTime = new Date(`2000-01-01T${shiftData.from_time}`);
      const toTime = new Date(`2000-01-01T${shiftData.to_time}`);

      if (fromTime >= toTime) {
        return { success: false, error: 'End time must be after start time' };
      }
    }

    // 4. Check if shift code already exists
    const { data: existingShift, error: checkError } = await sb
      .from('shifts')
      .select('id, shift_code')
      .eq('tenant_id', window.currentTenantId)
      .eq('shift_code', shiftData.shift_code)
      .maybeSingle();

    if (checkError) {
      console.error('[createShift] Check error:', checkError);
      return { success: false, error: `Failed to check existing shift: ${checkError.message}` };
    }

    if (existingShift) {
      return { success: false, error: `Shift code '${shiftData.shift_code}' already exists` };
    }

    // 5. Build insert payload
    const insertPayload = {
      tenant_id: window.currentTenantId,
      shift_code: shiftData.shift_code.trim(),
      shift_name: shiftData.shift_name?.trim() || null,
      section_id: shiftData.section_id,
      from_time: shiftData.from_time,
      to_time: shiftData.to_time,
      is_active: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      updated_by: window.currentUserId
    };

    console.log('[createShift] Insert payload:', insertPayload);

    // 6. Insert shift record
    const { data: newShift, error: insertError } = await sb
      .from('shifts')
      .insert([insertPayload])
      .select()
      .single();

    if (insertError) {
      console.error('[createShift] Insert error:', insertError);
      return { success: false, error: `Failed to create shift: ${insertError.message}` };
    }

    console.log('[createShift] Successfully created shift:', newShift);

    // 7. Log audit change for CREATE action
    const auditResult = await window.logAuditChange(
      'shifts',
      newShift.id,
      'CREATE',
      null,
      insertPayload,
      `Created shift: ${shiftData.shift_code}${shiftData.shift_name ? ' - ' + shiftData.shift_name : ''}`
    );

    if (!auditResult.success) {
      console.warn('[createShift] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 8. Return success with created shift data
    return {
      success: true,
      data: newShift,
      message: 'Shift created successfully'
    };

  } catch (err) {
    console.error('[createShift] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.createShift = createShift;

// ====== SHIFT UPDATE FUNCTION WITH AUDIT LOGGING ======
/**
 * Updates a shift record with validation and audit logging
 * @param {string} shiftId - UUID of the shift to update
 * @param {object} updates - Object containing fields to update
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function updateShift(shiftId, updates) {
  try {
    console.log('[updateShift] Starting update for shift:', shiftId);
    console.log('[updateShift] Updates:', updates);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can update shifts';
      console.error('[updateShift]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[updateShift]', error);
      return { success: false, error };
    }

    if (!shiftId || !updates || typeof updates !== 'object') {
      const error = 'Invalid parameters: shiftId and updates object are required';
      console.error('[updateShift]', error);
      return { success: false, error };
    }

    // 2. Fetch current shift data from database
    const { data: currentShift, error: fetchError } = await sb
      .from('shifts')
      .select('*')
      .eq('id', shiftId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[updateShift] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch shift: ${fetchError.message}` };
    }

    if (!currentShift) {
      return { success: false, error: 'Shift not found' };
    }

    console.log('[updateShift] Current shift data:', currentShift);

    // 3. Validate that shift_code cannot be changed (immutable field)
    if (updates.shift_code !== undefined && updates.shift_code !== currentShift.shift_code) {
      const error = 'Shift code cannot be changed after creation. This field is immutable.';
      console.error('[updateShift]', error);
      return { success: false, error };
    }

    // 4. Calculate which fields actually changed (compare old vs new)
    const changedFields = {};
    const oldValues = {};
    const newValues = {};

    for (const [key, newValue] of Object.entries(updates)) {
      // Skip internal fields
      if (['id', 'tenant_id', 'created_at', 'updated_at', 'updated_by', 'deleted_at', 'deleted_by'].includes(key)) {
        continue;
      }

      const oldValue = currentShift[key];

      // Compare values (handle null/undefined equality)
      const isDifferent = oldValue !== newValue &&
        !(oldValue == null && newValue == null);

      if (isDifferent) {
        changedFields[key] = newValue;
        oldValues[key] = oldValue;
        newValues[key] = newValue;
      }
    }

    console.log('[updateShift] Changed fields:', changedFields);

    // 5. If no fields changed, return early with message
    if (Object.keys(changedFields).length === 0) {
      console.log('[updateShift] No changes detected');
      return {
        success: true,
        message: 'No changes detected',
        data: currentShift
      };
    }

    // 6. Update the shift record with changed fields plus updated_at and updated_by
    const updatePayload = {
      ...changedFields,
      updated_at: new Date().toISOString(),
      updated_by: window.currentUserId
    };

    console.log('[updateShift] Update payload:', updatePayload);

    const { data: updatedShift, error: updateError } = await sb
      .from('shifts')
      .update(updatePayload)
      .eq('id', shiftId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[updateShift] Update error:', updateError);
      return { success: false, error: `Failed to update shift: ${updateError.message}` };
    }

    console.log('[updateShift] Successfully updated shift:', updatedShift);

    // 6. Call logAuditChange() with old and new values (only changed fields)
    const auditResult = await window.logAuditChange(
      'shifts',
      shiftId,
      'UPDATE',
      oldValues,
      newValues,
      `Updated shift: ${Object.keys(changedFields).join(', ')}`
    );

    if (!auditResult.success) {
      console.warn('[updateShift] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 7. Return the updated shift data
    return {
      success: true,
      data: updatedShift,
      message: `Successfully updated ${Object.keys(changedFields).length} field(s)`
    };

  } catch (err) {
    console.error('[updateShift] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.updateShift = updateShift;

// ====== SHIFT DELETE FUNCTION WITH VALIDATION AND AUDIT LOGGING ======
/**
 * Soft deletes a shift with validation checks and audit logging
 * @param {string} shiftId - UUID of the shift to delete
 * @param {string} reason - Optional reason for deletion
 * @returns {Promise<{success: boolean, data?: object, error?: string, hasBlockers?: boolean, futureAssignments?: number}>}
 */
async function deleteShift(shiftId, reason = null) {
  try {
    console.log('[deleteShift] Starting delete for shift:', shiftId);
    console.log('[deleteShift] Reason:', reason);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can delete shifts';
      console.error('[deleteShift]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[deleteShift]', error);
      return { success: false, error };
    }

    if (!shiftId) {
      const error = 'Invalid parameter: shiftId is required';
      console.error('[deleteShift]', error);
      return { success: false, error };
    }

    // 2. Fetch current shift data
    const { data: currentShift, error: fetchError } = await sb
      .from('shifts')
      .select('*')
      .eq('id', shiftId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[deleteShift] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch shift: ${fetchError.message}` };
    }

    if (!currentShift) {
      return { success: false, error: 'Shift not found' };
    }

    console.log('[deleteShift] Current shift:', currentShift);

    // 3. Check if shift is already inactive
    if (currentShift.deleted_at) {
      const error = 'Shift is already inactive';
      console.warn('[deleteShift]', error);
      return { success: false, error };
    }

    // 4. Check for future shift_assignments using this shift
    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD format

    const { data: futureAssignments, error: assignmentsError } = await sb
      .from('shift_assignments')
      .select('work_date', { count: 'exact', head: false })
      .eq('tenant_id', window.currentTenantId)
      .eq('shift_id', shiftId)
      .gte('work_date', today);

    if (assignmentsError) {
      console.error('[deleteShift] Future assignments check error:', assignmentsError);
      return { success: false, error: `Failed to check future assignments: ${assignmentsError.message}` };
    }

    const futureAssignmentCount = futureAssignments?.length || 0;
    console.log('[deleteShift] Future assignments count:', futureAssignmentCount);

    if (futureAssignmentCount > 0) {
      const error = `Cannot delete shift with ${futureAssignmentCount} future assignment(s)`;
      console.warn('[deleteShift]', error);
      return {
        success: false,
        error,
        hasBlockers: true,
        futureAssignments: futureAssignmentCount
      };
    }

    // 5. No blockers found - proceed with soft delete
    const now = new Date().toISOString();
    const updatePayload = {
      deleted_at: now,
      deleted_by: window.currentUserId,
      updated_at: now,
      updated_by: window.currentUserId
    };

    console.log('[deleteShift] Update payload:', updatePayload);

    const { data: deletedShift, error: updateError } = await sb
      .from('shifts')
      .update(updatePayload)
      .eq('id', shiftId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[deleteShift] Update error:', updateError);
      return { success: false, error: `Failed to delete shift: ${updateError.message}` };
    }

    console.log('[deleteShift] Successfully deleted shift:', deletedShift);

    // 6. Call logAuditChange() with action='DELETE'
    const oldValues = {
      deleted_at: currentShift.deleted_at,
      deleted_by: currentShift.deleted_by
    };

    const newValues = {
      deleted_at: now,
      deleted_by: window.currentUserId
    };

    const description = reason
      ? `Deleted shift: ${reason}`
      : 'Deleted shift (soft delete)';

    const auditResult = await window.logAuditChange(
      'shifts',
      shiftId,
      'DELETE',
      oldValues,
      newValues,
      description
    );

    if (!auditResult.success) {
      console.warn('[deleteShift] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 7. Return success with updated shift data
    return {
      success: true,
      data: deletedShift,
      message: 'Shift successfully deleted (soft delete)'
    };

  } catch (err) {
    console.error('[deleteShift] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.deleteShift = deleteShift;

// ====== SHIFT RESTORE FUNCTION WITH AUDIT LOGGING ======
/**
 * Restores a soft-deleted shift with audit logging
 * @param {string} shiftId - UUID of the shift to restore
 * @returns {Promise<{success: boolean, data?: object, error?: string, message?: string}>}
 */
async function restoreShift(shiftId) {
  try {
    console.log('[restoreShift] Starting restore for shift:', shiftId);

    // 1. Validate that user is ADMIN or SUPERADMIN
    const currentRole = window.currentRole;
    if (!currentRole || !['ADMIN', 'SUPERADMIN'].includes(currentRole)) {
      const error = 'Unauthorized: Only ADMIN or SUPERADMIN can restore shifts';
      console.error('[restoreShift]', error);
      return { success: false, error };
    }

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[restoreShift]', error);
      return { success: false, error };
    }

    if (!shiftId) {
      const error = 'Invalid parameter: shiftId is required';
      console.error('[restoreShift]', error);
      return { success: false, error };
    }

    // 2. Fetch current shift data
    const { data: currentShift, error: fetchError } = await sb
      .from('shifts')
      .select('*')
      .eq('id', shiftId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[restoreShift] Fetch error:', fetchError);
      return { success: false, error: `Failed to fetch shift: ${fetchError.message}` };
    }

    if (!currentShift) {
      return { success: false, error: 'Shift not found' };
    }

    console.log('[restoreShift] Current shift:', currentShift);

    // 3. Check if shift is already active
    if (!currentShift.deleted_at) {
      const error = 'Shift is already active';
      console.warn('[restoreShift]', error);
      return { success: false, error };
    }

    // 4. Update shift - restore to active status
    const now = new Date().toISOString();
    const updatePayload = {
      deleted_at: null,
      deleted_by: null,
      updated_at: now,
      updated_by: window.currentUserId
    };

    console.log('[restoreShift] Update payload:', updatePayload);

    const { data: restoredShift, error: updateError } = await sb
      .from('shifts')
      .update(updatePayload)
      .eq('id', shiftId)
      .eq('tenant_id', window.currentTenantId)
      .select()
      .single();

    if (updateError) {
      console.error('[restoreShift] Update error:', updateError);
      return { success: false, error: `Failed to restore shift: ${updateError.message}` };
    }

    console.log('[restoreShift] Successfully restored shift:', restoredShift);

    // 5. Call logAuditChange() with action='RESTORE'
    const oldValues = {
      deleted_at: currentShift.deleted_at,
      deleted_by: currentShift.deleted_by
    };

    const newValues = {
      deleted_at: null,
      deleted_by: null
    };

    const auditResult = await window.logAuditChange(
      'shifts',
      shiftId,
      'RESTORE',
      oldValues,
      newValues,
      'Restored shift from inactive status'
    );

    if (!auditResult.success) {
      console.warn('[restoreShift] Audit log failed:', auditResult.error);
      // Don't fail the whole operation if audit logging fails
    }

    // 6. Return success with updated shift data
    return {
      success: true,
      data: restoredShift,
      message: 'Shift successfully restored to active status'
    };

  } catch (err) {
    console.error('[restoreShift] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.restoreShift = restoreShift;

// ====== RESTORE CONFIRMATION FUNCTIONS ======

/**
 * Shows confirmation dialog for restoring (reactivating) an employee
 * @param {string} employeeId - UUID of the employee to restore
 * @returns {Promise<void>}
 */
async function restoreEmployeeConfirm(employeeId) {
  try {
    console.log('[restoreEmployeeConfirm] Starting confirmation for employee:', employeeId);

    // 1. Fetch employee data to show name in dialog
    const { data: employee, error: fetchError } = await sb
      .from('employees')
      .select('id, employee_code, full_name')
      .eq('id', employeeId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[restoreEmployeeConfirm] Error fetching employee:', fetchError);
      alert('Failed to load employee data: ' + fetchError.message);
      return;
    }

    if (!employee) {
      alert('Employee not found');
      return;
    }

    // 2. Show simple confirmation dialog
    window.showConfirmDialog({
      title: 'Reactivate Employee',
      message: `Are you sure you want to reactivate ${employee.full_name} (${employee.employee_code})? This will make the employee active again and they will appear in active employee lists.`,
      requireReason: false,
      confirmText: 'Reactivate',
      confirmClass: 'btn-success',
      onConfirm: async () => {
        console.log('[restoreEmployeeConfirm] User confirmed reactivation');

        // 3. Call window.restoreEmployee
        const result = await window.restoreEmployee(employeeId);

        if (result.success) {
          alert(`Employee ${employee.full_name} reactivated successfully`);

          // 4. Refresh employee list if function exists
          if (window.refreshEmployeeList) {
            window.refreshEmployeeList();
          }
        } else {
          alert('Failed to reactivate employee: ' + result.error);
        }
      }
    });

  } catch (err) {
    console.error('[restoreEmployeeConfirm] Unexpected error:', err);
    alert('An unexpected error occurred: ' + err.message);
  }
}

// Make the function globally available
window.restoreEmployeeConfirm = restoreEmployeeConfirm;

/**
 * Shows confirmation dialog for restoring (reactivating) a store
 * @param {string} storeId - UUID of the store to restore
 * @returns {Promise<void>}
 */
async function restoreStoreConfirm(storeId) {
  try {
    console.log('[restoreStoreConfirm] Starting confirmation for store:', storeId);

    // 1. Fetch store data to show name in dialog
    const { data: store, error: fetchError } = await sb
      .from('stores')
      .select('id, store_code')
      .eq('id', storeId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[restoreStoreConfirm] Error fetching store:', fetchError);
      alert('Failed to load store data: ' + fetchError.message);
      return;
    }

    if (!store) {
      alert('Store not found');
      return;
    }

    // 2. Show simple confirmation dialog
    window.showConfirmDialog({
      title: 'Reactivate Store',
      message: `Are you sure you want to reactivate store ${store.store_code}? This will make the store active again and it will appear in active store lists.`,
      requireReason: false,
      confirmText: 'Reactivate',
      confirmClass: 'btn-success',
      onConfirm: async () => {
        console.log('[restoreStoreConfirm] User confirmed reactivation');

        // 3. Call window.restoreStore
        const result = await window.restoreStore(storeId);

        if (result.success) {
          alert(`Store ${store.store_code} reactivated successfully`);

          // 4. Refresh store list if function exists
          if (window.refreshStoreList) {
            window.refreshStoreList();
          }
        } else {
          alert('Failed to reactivate store: ' + result.error);
        }
      }
    });

  } catch (err) {
    console.error('[restoreStoreConfirm] Unexpected error:', err);
    alert('An unexpected error occurred: ' + err.message);
  }
}

// Make the function globally available
window.restoreStoreConfirm = restoreStoreConfirm;

/**
 * Shows confirmation dialog for restoring (reactivating) a section
 * @param {string} sectionId - UUID of the section to restore
 * @returns {Promise<void>}
 */
async function restoreSectionConfirm(sectionId) {
  try {
    console.log('[restoreSectionConfirm] Starting confirmation for section:', sectionId);

    // 1. Fetch section data to show name in dialog
    const { data: section, error: fetchError } = await sb
      .from('sections')
      .select('id, section_code, section_name')
      .eq('id', sectionId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[restoreSectionConfirm] Error fetching section:', fetchError);
      alert('Failed to load section data: ' + fetchError.message);
      return;
    }

    if (!section) {
      alert('Section not found');
      return;
    }

    // 2. Show simple confirmation dialog
    window.showConfirmDialog({
      title: 'Reactivate Section',
      message: `Are you sure you want to reactivate section ${section.section_name} (${section.section_code})? This will make the section active again and it will appear in active section lists.`,
      requireReason: false,
      confirmText: 'Reactivate',
      confirmClass: 'btn-success',
      onConfirm: async () => {
        console.log('[restoreSectionConfirm] User confirmed reactivation');

        // 3. Call window.restoreSection
        const result = await window.restoreSection(sectionId);

        if (result.success) {
          alert(`Section ${section.section_name} reactivated successfully`);

          // 4. Refresh section list if function exists
          if (window.refreshSectionList) {
            window.refreshSectionList();
          }
        } else {
          alert('Failed to reactivate section: ' + result.error);
        }
      }
    });

  } catch (err) {
    console.error('[restoreSectionConfirm] Unexpected error:', err);
    alert('An unexpected error occurred: ' + err.message);
  }
}

// Make the function globally available
window.restoreSectionConfirm = restoreSectionConfirm;

/**
 * Shows confirmation dialog for restoring (reactivating) a shift
 * @param {string} shiftId - UUID of the shift to restore
 * @returns {Promise<void>}
 */
async function restoreShiftConfirm(shiftId) {
  try {
    console.log('[restoreShiftConfirm] Starting confirmation for shift:', shiftId);

    // 1. Fetch shift data to show name in dialog
    const { data: shift, error: fetchError } = await sb
      .from('shifts')
      .select('id, shift_code, shift_name')
      .eq('id', shiftId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[restoreShiftConfirm] Error fetching shift:', fetchError);
      alert('Failed to load shift data: ' + fetchError.message);
      return;
    }

    if (!shift) {
      alert('Shift not found');
      return;
    }

    // 2. Show simple confirmation dialog
    window.showConfirmDialog({
      title: 'Reactivate Shift',
      message: `Are you sure you want to reactivate shift ${shift.shift_name} (${shift.shift_code})? This will make the shift active again and it will appear in active shift lists.`,
      requireReason: false,
      confirmText: 'Reactivate',
      confirmClass: 'btn-success',
      onConfirm: async () => {
        console.log('[restoreShiftConfirm] User confirmed reactivation');

        // 3. Call window.restoreShift
        const result = await window.restoreShift(shiftId);

        if (result.success) {
          alert(`Shift ${shift.shift_name} reactivated successfully`);

          // 4. Refresh shift list if function exists
          if (window.refreshShiftList) {
            window.refreshShiftList();
          }
        } else {
          alert('Failed to reactivate shift: ' + result.error);
        }
      }
    });

  } catch (err) {
    console.error('[restoreShiftConfirm] Unexpected error:', err);
    alert('An unexpected error occurred: ' + err.message);
  }
}

// Make the function globally available
window.restoreShiftConfirm = restoreShiftConfirm;

// ====== CONFIRM DELETE STORE WITH BLOCKER DETECTION ======
/**
 * Shows confirmation dialog for deleting store with blocker detection
 * Handles active sections blocker
 * @param {string} storeId - UUID of the store to delete
 * @returns {Promise<void>}
 */
async function confirmDeleteStore(storeId) {
  try {
    console.log('[confirmDeleteStore] Starting confirmation for store:', storeId);

    // 1. Fetch store data to show name in dialog
    const { data: store, error: fetchError } = await sb
      .from('stores')
      .select('id, store_code, store_address')
      .eq('id', storeId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[confirmDeleteStore] Error fetching store:', fetchError);
      alert('Failed to load store data: ' + fetchError.message);
      return;
    }

    if (!store) {
      alert('Store not found');
      return;
    }

    console.log('[confirmDeleteStore] Store:', store);

    // 2. Call window.deleteStore with null reason to check for blockers
    const checkResult = await window.deleteStore(storeId, null);

    console.log('[confirmDeleteStore] Check result:', checkResult);

    // 3. Handle response based on blockers
    if (checkResult.hasBlockers) {
      // If activeSections > 0
      if (checkResult.activeSections && checkResult.activeSections > 0) {
        const sectionsCount = checkResult.activeSections;
        const sectionsWord = sectionsCount === 1 ? 'section' : 'sections';

        window.showConfirmDialog({
          title: 'Cannot Deactivate Store',
          message: `Cannot deactivate store ${store.store_code}. This store has ${sectionsCount} active ${sectionsWord}. You must deactivate all sections in this store before deactivating the store itself.`,
          requireReason: false,
          confirmText: 'OK',
          confirmClass: 'btn-secondary',
          onConfirm: () => {
            // Just close the dialog, no action needed
            console.log('[confirmDeleteStore] User acknowledged active sections blocker');
          }
        });
        return;
      }

      // If we get here, there's some other blocker
      alert('Cannot deactivate store: ' + checkResult.error);
      return;
    }

    // 4. If no blockers, show normal confirmation dialog with reason textarea
    window.showConfirmDialog({
      title: 'Deactivate Store',
      message: `Are you sure you want to deactivate store ${store.store_code}? This will mark the store as inactive and it will no longer appear in active store lists.`,
      requireReason: true,
      confirmText: 'Deactivate',
      confirmClass: 'btn-danger',
      onConfirm: async (reason) => {
        console.log('[confirmDeleteStore] User confirmed deactivation with reason:', reason);

        // Call window.deleteStore with the reason
        const result = await window.deleteStore(storeId, reason);

        if (result.success) {
          alert(`Store ${store.store_code} deactivated successfully`);

          // Refresh store list if function exists
          if (window.refreshStoreList) {
            window.refreshStoreList();
          }
        } else {
          alert('Failed to deactivate store: ' + result.error);
        }
      }
    });

  } catch (err) {
    console.error('[confirmDeleteStore] Unexpected error:', err);
    alert('An unexpected error occurred: ' + err.message);
  }
}

// Make the function globally available
window.confirmDeleteStore = confirmDeleteStore;

// ====== CONFIRM DELETE SECTION WITH BLOCKER DETECTION ======
/**
 * Shows confirmation dialog for deleting section with blocker detection
 * Handles active employees and section masters blockers
 * @param {string} sectionId - UUID of the section to delete
 * @returns {Promise<void>}
 */
async function confirmDeleteSection(sectionId) {
  try {
    console.log('[confirmDeleteSection] Starting confirmation for section:', sectionId);

    // 1. Fetch section data to show name in dialog
    const { data: section, error: fetchError } = await sb
      .from('sections')
      .select('id, section_code, section_name')
      .eq('id', sectionId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[confirmDeleteSection] Error fetching section:', fetchError);
      alert('Failed to load section data: ' + fetchError.message);
      return;
    }

    if (!section) {
      alert('Section not found');
      return;
    }

    console.log('[confirmDeleteSection] Section:', section);

    // 2. Call window.deleteSection with null reason to check for blockers
    const checkResult = await window.deleteSection(sectionId, null);

    console.log('[confirmDeleteSection] Check result:', checkResult);

    // 3. Handle response based on blockers
    if (checkResult.hasBlockers) {
      let blockerMessages = [];

      // Check for active employees
      if (checkResult.activeEmployees && checkResult.activeEmployees > 0) {
        const employeesCount = checkResult.activeEmployees;
        const employeesWord = employeesCount === 1 ? 'employee' : 'employees';
        blockerMessages.push(`${employeesCount} active ${employeesWord}`);
      }

      // Check for section masters
      if (checkResult.sectionMasters && checkResult.sectionMasters > 0) {
        const mastersCount = checkResult.sectionMasters;
        const mastersWord = mastersCount === 1 ? 'Section Master assignment' : 'Section Master assignments';
        blockerMessages.push(`${mastersCount} ${mastersWord}`);
      }

      if (blockerMessages.length > 0) {
        const blockerText = blockerMessages.join(' and ');

        window.showConfirmDialog({
          title: 'Cannot Deactivate Section',
          message: `Cannot deactivate section ${section.section_name}. This section has ${blockerText}. You must remove or reassign these before deactivating the section.`,
          requireReason: false,
          confirmText: 'OK',
          confirmClass: 'btn-secondary',
          onConfirm: () => {
            // Just close the dialog, no action needed
            console.log('[confirmDeleteSection] User acknowledged blockers');
          }
        });
        return;
      }

      // If we get here, there's some other blocker
      alert('Cannot deactivate section: ' + checkResult.error);
      return;
    }

    // 4. If no blockers, show normal confirmation dialog with reason textarea
    window.showConfirmDialog({
      title: 'Deactivate Section',
      message: `Are you sure you want to deactivate section ${section.section_name} (${section.section_code})? This will mark the section as inactive and it will no longer appear in active section lists.`,
      requireReason: true,
      confirmText: 'Deactivate',
      confirmClass: 'btn-danger',
      onConfirm: async (reason) => {
        console.log('[confirmDeleteSection] User confirmed deactivation with reason:', reason);

        // Call window.deleteSection with the reason
        const result = await window.deleteSection(sectionId, reason);

        if (result.success) {
          alert(`Section ${section.section_name} deactivated successfully`);

          // Refresh section list if function exists
          if (window.refreshSectionList) {
            window.refreshSectionList();
          }
        } else {
          alert('Failed to deactivate section: ' + result.error);
        }
      }
    });

  } catch (err) {
    console.error('[confirmDeleteSection] Unexpected error:', err);
    alert('An unexpected error occurred: ' + err.message);
  }
}

// Make the function globally available
window.confirmDeleteSection = confirmDeleteSection;

// ====== CONFIRM DELETE SHIFT WITH BLOCKER DETECTION ======
/**
 * Shows confirmation dialog for deleting shift with blocker detection
 * Handles future shift assignments blocker
 * @param {string} shiftId - UUID of the shift to delete
 * @returns {Promise<void>}
 */
async function confirmDeleteShift(shiftId) {
  try {
    console.log('[confirmDeleteShift] Starting confirmation for shift:', shiftId);

    // 1. Fetch shift data to show name in dialog
    const { data: shift, error: fetchError } = await sb
      .from('shifts')
      .select('id, shift_code, shift_name')
      .eq('id', shiftId)
      .eq('tenant_id', window.currentTenantId)
      .single();

    if (fetchError) {
      console.error('[confirmDeleteShift] Error fetching shift:', fetchError);
      alert('Failed to load shift data: ' + fetchError.message);
      return;
    }

    if (!shift) {
      alert('Shift not found');
      return;
    }

    console.log('[confirmDeleteShift] Shift:', shift);

    // 2. Call window.deleteShift with null reason to check for blockers
    const checkResult = await window.deleteShift(shiftId, null);

    console.log('[confirmDeleteShift] Check result:', checkResult);

    // 3. Handle response based on blockers
    if (checkResult.hasBlockers) {
      // If futureAssignments > 0
      if (checkResult.futureAssignments && checkResult.futureAssignments > 0) {
        const assignmentsCount = checkResult.futureAssignments;
        const assignmentsWord = assignmentsCount === 1 ? 'assignment' : 'assignments';

        window.showConfirmDialog({
          title: 'Cannot Deactivate Shift',
          message: `Cannot deactivate shift ${shift.shift_name}. This shift has ${assignmentsCount} future ${assignmentsWord}. You must either remove the shift assignments manually first, or click below to automatically remove all future assignments and deactivate the shift.`,
          requireReason: true,
          confirmText: 'Remove Assignments & Deactivate',
          confirmClass: 'btn-danger',
          onConfirm: async (reason) => {
            console.log('[confirmDeleteShift] User chose to remove assignments and deactivate');
            // Call deleteShiftWithAssignments function
            const result = await window.deleteShiftWithAssignments(shiftId, reason);

            if (result.success) {
              alert(`Shift ${shift.shift_name} deactivated successfully. ${assignmentsCount} future ${assignmentsWord} removed.`);
              // Refresh shift list if function exists
              if (window.refreshShiftList) {
                window.refreshShiftList();
              }
            } else {
              alert('Failed to deactivate shift: ' + result.error);
            }
          }
        });
        return;
      }

      // If we get here, there's some other blocker
      alert('Cannot deactivate shift: ' + checkResult.error);
      return;
    }

    // 4. If no blockers, show normal confirmation dialog with reason textarea
    window.showConfirmDialog({
      title: 'Deactivate Shift',
      message: `Are you sure you want to deactivate shift ${shift.shift_name} (${shift.shift_code})? This will mark the shift as inactive and it will no longer appear in active shift lists.`,
      requireReason: true,
      confirmText: 'Deactivate',
      confirmClass: 'btn-danger',
      onConfirm: async (reason) => {
        console.log('[confirmDeleteShift] User confirmed deactivation with reason:', reason);

        // Call window.deleteShift with the reason
        const result = await window.deleteShift(shiftId, reason);

        if (result.success) {
          alert(`Shift ${shift.shift_name} deactivated successfully`);

          // Refresh shift list if function exists
          if (window.refreshShiftList) {
            window.refreshShiftList();
          }
        } else {
          alert('Failed to deactivate shift: ' + result.error);
        }
      }
    });

  } catch (err) {
    console.error('[confirmDeleteShift] Unexpected error:', err);
    alert('An unexpected error occurred: ' + err.message);
  }
}

// Make the function globally available
window.confirmDeleteShift = confirmDeleteShift;

// ====== DELETE SHIFT WITH FUTURE ASSIGNMENTS REMOVAL ======
/**
 * Deletes all future shift assignments for a shift and then deactivates the shift
 * Logs both actions to audit_logs
 * @param {string} shiftId - UUID of the shift to delete
 * @param {string} reason - Optional reason for deletion
 * @returns {Promise<{success: boolean, data?: object, error?: string, assignmentsDeleted?: number}>}
 */
async function deleteShiftWithAssignments(shiftId, reason = null) {
  try {
    console.log('[deleteShiftWithAssignments] Starting process for shift:', shiftId);
    console.log('[deleteShiftWithAssignments] Reason:', reason);

    // Validate required context
    if (!window.currentUserId || !window.currentTenantId) {
      const error = 'Missing user or tenant context';
      console.error('[deleteShiftWithAssignments]', error);
      return { success: false, error };
    }

    if (!shiftId) {
      const error = 'Invalid parameter: shiftId is required';
      console.error('[deleteShiftWithAssignments]', error);
      return { success: false, error };
    }

    // Get today's date in YYYY-MM-DD format for comparison
    const today = new Date().toISOString().split('T')[0];

    // 1. Fetch all future shift assignments to log them before deletion
    const { data: futureAssignments, error: fetchError } = await sb
      .from('shift_assignments')
      .select('*')
      .eq('shift_id', shiftId)
      .eq('tenant_id', window.currentTenantId)
      .gte('work_date', today);

    if (fetchError) {
      console.error('[deleteShiftWithAssignments] Error fetching future assignments:', fetchError);
      return { success: false, error: fetchError.message };
    }

    const assignmentsCount = futureAssignments?.length || 0;
    console.log('[deleteShiftWithAssignments] Found', assignmentsCount, 'future shift assignments to delete');

    // 2. Delete all future shift_assignments for this shift
    if (assignmentsCount > 0) {
      const { error: deleteError } = await sb
        .from('shift_assignments')
        .delete()
        .eq('shift_id', shiftId)
        .eq('tenant_id', window.currentTenantId)
        .gte('work_date', today);

      if (deleteError) {
        console.error('[deleteShiftWithAssignments] Error deleting shift assignments:', deleteError);
        return { success: false, error: 'Failed to delete shift assignments: ' + deleteError.message };
      }

      console.log('[deleteShiftWithAssignments] Successfully deleted', assignmentsCount, 'future shift assignments');

      // 3. Log the shift assignment deletions to audit_logs
      const assignmentDeletionAudit = await window.logAuditChange(
        'shift_assignments',
        shiftId, // Using shift_id as record_id since we're deleting multiple assignments
        'DELETE',
        { shift_assignments: futureAssignments },
        null,
        `Removed ${assignmentsCount} future shift assignment(s) before deactivating shift. Reason: ${reason || 'Not specified'}`
      );

      if (!assignmentDeletionAudit.success) {
        console.warn('[deleteShiftWithAssignments] Failed to log assignment deletions to audit:', assignmentDeletionAudit.error);
      }
    }

    // 4. Call window.deleteShift to deactivate the shift
    // This will also create its own audit log entry
    const deleteResult = await window.deleteShift(shiftId, reason);

    if (!deleteResult.success) {
      console.error('[deleteShiftWithAssignments] Failed to delete shift:', deleteResult.error);
      return {
        success: false,
        error: deleteResult.error,
        assignmentsDeleted: assignmentsCount // Still return how many assignments were deleted
      };
    }

    console.log('[deleteShiftWithAssignments] Successfully deleted shift after removing assignments');

    // 5. Return success with details
    return {
      success: true,
      data: deleteResult.data,
      assignmentsDeleted: assignmentsCount,
      message: `Shift deactivated successfully. ${assignmentsCount} future shift assignment(s) removed.`
    };

  } catch (err) {
    console.error('[deleteShiftWithAssignments] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred'
    };
  }
}

// Make the function globally available
window.deleteShiftWithAssignments = deleteShiftWithAssignments;

// ====== AUDIT LOGS LOADING AND RENDERING FUNCTION ======
/**
 * Loads and renders audit logs with filters, pagination, and enrichment
 * @param {Object} filters - Filter parameters
 * @param {string} filters.tableName - Filter by table name (optional)
 * @param {string} filters.action - Filter by action type (optional)
 * @param {string} filters.dateFrom - Filter by start date (optional)
 * @param {string} filters.dateTo - Filter by end date (optional)
 * @param {string} filters.userId - Filter by user ID (optional)
 * @param {number} filters.page - Page number (default: 1)
 * @param {number} filters.limit - Results per page (default: 20)
 * @returns {Promise<{success: boolean, data?: array, total?: number, error?: string}>}
 */
async function loadAuditLogs(filters = {}) {
  try {
    console.log('[loadAuditLogs] Loading audit logs with filters:', filters);

    // Validate tenant context
    if (!window.currentTenantId) {
      return { success: false, error: 'Missing tenant context' };
    }

    // Set defaults
    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const offset = (page - 1) * limit;

    // 1. Build Supabase query with filters
    let query = sb
      .from('audit_logs')
      .select('*, admin_users!audit_logs_changed_by_fkey(id, full_name, email)', { count: 'exact' })
      .eq('tenant_id', window.currentTenantId);

    // Apply table name filter
    if (filters.tableName) {
      query = query.eq('table_name', filters.tableName);
    }

    // Apply action filter
    if (filters.action) {
      query = query.eq('action', filters.action);
    }

    // Apply date range filters
    if (filters.dateFrom) {
      query = query.gte('changed_at', filters.dateFrom + 'T00:00:00Z');
    }

    if (filters.dateTo) {
      query = query.lte('changed_at', filters.dateTo + 'T23:59:59Z');
    }

    // Apply user filter
    if (filters.userId) {
      query = query.eq('changed_by', filters.userId);
    }

    // 2. Order by changed_at DESC
    query = query.order('changed_at', { ascending: false });

    // 3. Apply pagination
    query = query.range(offset, offset + limit - 1);

    // Execute query
    const { data: logs, error, count } = await query;

    if (error) {
      console.error('[loadAuditLogs] Error fetching logs:', error);
      return { success: false, error: error.message };
    }

    console.log('[loadAuditLogs] Fetched', logs?.length || 0, 'logs out of', count, 'total');

    // 4. Enrich each log entry with user name and record identifier
    const enrichedLogs = await Promise.all(logs.map(async (log) => {
      const enriched = { ...log };

      // Add user name (already joined)
      enriched.userName = log.admin_users?.full_name || 'Unknown User';
      enriched.userEmail = log.admin_users?.email || '';

      // 5. Try to get record identifier (name, code, etc.)
      enriched.recordIdentifier = await getRecordIdentifier(log.table_name, log.record_id, log.new_values, log.old_values);

      // 6. Format field-level changes
      enriched.fieldChanges = formatFieldChanges(log.old_values, log.new_values, log.action);

      return enriched;
    }));

    return {
      success: true,
      data: enrichedLogs,
      total: count,
      page: page,
      limit: limit,
      totalPages: Math.ceil(count / limit)
    };

  } catch (err) {
    console.error('[loadAuditLogs] Unexpected error:', err);
    return {
      success: false,
      error: err.message || 'An unexpected error occurred while loading audit logs'
    };
  }
}

/**
 * Gets a human-readable identifier for a record
 * @param {string} tableName - Table name
 * @param {string} recordId - Record UUID
 * @param {object} newValues - New values from audit log
 * @param {object} oldValues - Old values from audit log
 * @returns {Promise<string>} - Record identifier
 */
async function getRecordIdentifier(tableName, recordId, newValues, oldValues) {
  try {
    // Try to get from new_values or old_values first (cheaper)
    const values = newValues || oldValues || {};

    // Define identifier fields for each table
    const identifierFields = {
      'employees': ['full_name', 'employee_code'],
      'stores': ['store_code', 'store_address'],
      'sections': ['section_name', 'section_code'],
      'shifts': ['shift_name', 'shift_code'],
      'shift_assignments': ['work_date', 'employee_id']
    };

    const fields = identifierFields[tableName];
    if (fields) {
      for (const field of fields) {
        if (values[field]) {
          return values[field];
        }
      }
    }

    // If not found in values, try to fetch from database
    const { data, error } = await sb
      .from(tableName)
      .select('*')
      .eq('id', recordId)
      .single();

    if (error || !data) {
      return recordId.substring(0, 8) + '...'; // Return shortened UUID
    }

    // Try to find identifier in fetched data
    if (fields) {
      for (const field of fields) {
        if (data[field]) {
          return data[field];
        }
      }
    }

    return recordId.substring(0, 8) + '...';

  } catch (err) {
    console.error('[getRecordIdentifier] Error:', err);
    return recordId.substring(0, 8) + '...';
  }
}

/**
 * Formats field-level changes in a readable format
 * @param {object} oldValues - Old values JSONB
 * @param {object} newValues - New values JSONB
 * @param {string} action - Action type
 * @returns {array} - Array of formatted change strings
 */
function formatFieldChanges(oldValues, newValues, action) {
  const changes = [];

  if (action === 'CREATE') {
    // For CREATE, show new values
    if (newValues && typeof newValues === 'object') {
      Object.keys(newValues).forEach(key => {
        if (!['id', 'tenant_id', 'created_at', 'updated_at'].includes(key)) {
          changes.push({
            field: key,
            oldValue: null,
            newValue: newValues[key],
            formatted: `${key}: (new) → ${formatValue(newValues[key])}`
          });
        }
      });
    }
    return changes;
  }

  if (action === 'DELETE') {
    // For DELETE, show old values
    if (oldValues && typeof oldValues === 'object') {
      Object.keys(oldValues).forEach(key => {
        if (!['id', 'tenant_id', 'created_at', 'updated_at'].includes(key)) {
          changes.push({
            field: key,
            oldValue: oldValues[key],
            newValue: null,
            formatted: `${key}: ${formatValue(oldValues[key])} → (deleted)`
          });
        }
      });
    }
    return changes;
  }

  if (action === 'UPDATE') {
    // For UPDATE, show changes
    if (oldValues && newValues && typeof oldValues === 'object' && typeof newValues === 'object') {
      // Get all unique keys
      const allKeys = new Set([...Object.keys(oldValues), ...Object.keys(newValues)]);

      allKeys.forEach(key => {
        // Skip system fields
        if (['id', 'tenant_id', 'created_at'].includes(key)) {
          return;
        }

        const oldVal = oldValues[key];
        const newVal = newValues[key];

        // Check if values are different
        if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
          changes.push({
            field: key,
            oldValue: oldVal,
            newValue: newVal,
            formatted: `${key}: '${formatValue(oldVal)}' → '${formatValue(newVal)}'`
          });
        }
      });
    }
    return changes;
  }

  if (action === 'RESTORE') {
    // For RESTORE, show that deleted_at was cleared
    changes.push({
      field: 'status',
      oldValue: 'inactive',
      newValue: 'active',
      formatted: 'status: inactive → active'
    });
    return changes;
  }

  return changes;
}

/**
 * Formats a value for display
 * @param {any} value - Value to format
 * @returns {string} - Formatted value
 */
function formatValue(value) {
  if (value === null || value === undefined) {
    return 'null';
  }

  if (typeof value === 'object') {
    return JSON.stringify(value);
  }

  if (typeof value === 'string') {
    // Truncate long strings
    if (value.length > 50) {
      return value.substring(0, 50) + '...';
    }
    return value;
  }

  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }

  return String(value);
}

// Make the function globally available
window.loadAuditLogs = loadAuditLogs;
window.getRecordIdentifier = getRecordIdentifier;
window.formatFieldChanges = formatFieldChanges;
window.formatValue = formatValue;

// ====== MONTHLY ASSIGNMENTS (read + render) ======
function _daysInMonth(year, month1to12) {
  return new Date(year, month1to12, 0).getDate();
}
function _ymdLocal(d) {
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d - tz).toISOString().slice(0, 10);
}

async function fetchMonthlyAssignments(year, month1to12) {
  if (!window.currentTenantId) return { rows: [], employees: [], sections: [], shifts: [] };

  // 1..31 columns
  const first = new Date(year, month1to12 - 1, 1);
  const next = new Date(year, month1to12, 1);

  // Pull assignments in the month (no section filter => all sections)
  const { data: asg, error: eA } = await sb
    .from("shift_assignments")
    .select("employee_id, shift_id, work_date, section_id")
    .eq("tenant_id", window.currentTenantId)
    .gte("work_date", _ymdLocal(first))
    .lt("work_date", _ymdLocal(next));
  if (eA) { console.warn("[monthly] assignments error", eA); return { rows: [], employees: [], sections: [], shifts: [] }; }

  // Pull dictionaries (employees/sections/shifts) once
  const [empRes, secRes, shRes] = await Promise.all([
    sb.from("employees").select("id, full_name, employee_code, section_id").eq("tenant_id", window.currentTenantId),
    sb.from("sections").select("id, section_code, section_name").eq("tenant_id", window.currentTenantId),
    sb.from("shifts").select("id, shift_code, shift_name, from_time, to_time").eq("tenant_id", window.currentTenantId).eq("is_active", true),
  ]);
  const employees = empRes.error ? [] : (empRes.data || []);
  const sections = secRes.error ? [] : (secRes.data || []);
  const shifts = shRes.error ? [] : (shRes.data || []);

  return { rows: asg || [], employees, sections, shifts };
}

// async function renderMonthlyAssignments(sectionId, baseDate) {
//       const tenantId = (window.RSM && window.RSM.getCurrentTenantId && window.RSM.getCurrentTenantId()) || window.currentTenantId;
//   if (!tenantId) { 
//     // don-™t render a stale table if not hydrated yet
//     document.getElementById('monthlyAssignmentsTable')?.replaceChildren();
//     return;
//   }

//       // Guard: make sure baseDate is a real Date (UTC month start if needed)
// // Normalize baseDate and derive month range from the SELECTED month
// (function () {
//   const d = baseDate;
//   let b = (d instanceof Date && !isNaN(d)) ? new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)) : null;

//   if (!b && typeof d === "string") {
//     const m = d.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/);
//     if (m) b = new Date(Date.UTC(+m[1], +m[2] - 1, 1));
//   }
//   if (!b) {
//     // fallback to currently selected month
//     const now = new Date();
//     const ySel = document.getElementById("yearSelect")  || document.getElementById("year-select");
//     const mSel = document.getElementById("monthSelect") || document.getElementById("month-select");
//     const y = parseInt(ySel?.value || now.getUTCFullYear(), 10);
//     const m = parseInt(mSel?.value || (now.getUTCMonth() + 1), 10);
//     b = new Date(Date.UTC(y, m - 1, 1));
//   }
//   baseDate = b; // â† enforce selected month
// })();
// // ... use monthStart/monthEnd in your Supabase WHERE (gte/lt) ...


//   const host = document.getElementById('monthlyAssignmentsTable');
//   if (!host) return;

//   if (!sectionId || !baseDate) {
//     host.innerHTML = '';
//     return;
//   }

//   // month range
//   const year = baseDate.getUTCFullYear();
//   const month = baseDate.getUTCMonth();
//   const monthStart = new Date(Date.UTC(year, month, 1));
//   const nextMonth = new Date(Date.UTC(year, month + 1, 1));
//   const daysInMonth = Math.round((nextMonth - monthStart) / 86400000);

//   // employees in this section
//   const { data: employees } = await sb
//     .from('employees')
//     .select('id, full_name, employee_code')
//     .eq('tenant_id', window.currentTenantId)
//     .eq('section_id', sectionId)
//     .order('full_name');

//   // assignments in the month
//   const { data: rows } = await sb
//     .from('shift_assignments')
//     .select('employee_id, shift_id, work_date')
//     .eq('tenant_id', window.currentTenantId)
//     .eq('section_id', sectionId)
//     .gte('work_date', monthStart.toISOString().slice(0,10))
//     .lt('work_date', nextMonth.toISOString().slice(0,10));

//   // cache shifts/employees for friendly labels used by weekly viewer too
//   window.__frontCache = window.__frontCache || {};
//   window.__frontCache.employeesById = new Map((employees||[]).map(e => [e.id, e]));
//   // Preload shifts for this section (tiny fetch)
//   const { data: shifts } = await sb
//     .from('shifts')
//     .select('id, shift_code, from_time, to_time')
//     .eq('tenant_id', window.currentTenantId)
//     .eq('section_id', sectionId)
//     .eq('is_active', true);
//   window.__frontCache.shiftsById = new Map((shifts||[]).map(s => [s.id, s]));

//   // Build table
//   const thDays = Array.from({length: daysInMonth}, (_,i)=>`<th>${i+1}</th>`).join('');
//   const head = `<thead><tr><th>Employee</th>${thDays}</tr></thead>`;

//   const grid = new Map(); // key: empId -> Map(day -> shiftCode)
//   (rows || []).forEach(r => {
//     const d = new Date(r.work_date + 'T00:00:00Z');
//     const day = d.getUTCDate();
//     if (!grid.has(r.employee_id)) grid.set(r.employee_id, new Map());
//     const s = window.__frontCache.shiftsById.get(r.shift_id);
//     grid.get(r.employee_id).set(day, (s?.shift_code || '-¢'));
//   });

//   const bodyRows = (employees || []).map(e => {
//     const rowMap = grid.get(e.id) || new Map();
//     const tds = Array.from({length: daysInMonth}, (_,i) => {
//       const d = i+1;
//       const val = rowMap.get(d) || '';
//       return `<td>${val}</td>`;
//     }).join('');
//     const label = `${e.full_name}${e.employee_code ? ' ('+e.employee_code+')' : ''}`;
//     return `<tr><td>${label}</td>${tds}</tr>`;
//   }).join('');

//   host.innerHTML = `<table class="monthly-board">${head}<tbody>${bodyRows}</tbody></table>`;
// }

// ---- REAL monthly renderer (keep only this one) ----
// ===============================================================
// Main monthly assignments renderer
// ===============================================================
window.renderMonthlyAssignments = async function (sectionId, baseDate) {
  const host = document.getElementById('monthlyAssignmentsTable');
  const loader = document.getElementById('monthly-grid-loader');

  if (!host) return;

  // If no section/month, just return and keep loader visible
  if (!sectionId || !baseDate) {
    return;
  }

  // Show loader and clear content
  if (loader) loader.style.display = 'block';
  host.innerHTML = '';

  try {
    // SECURITY: Verify section access
    const hasAccess = await window.verifySectionAccess(sectionId);
    if (!hasAccess) {
      if (loader) loader.style.display = 'none';
      host.innerHTML = '<p class="error">Access denied to this section.</p>';
      return;
    }

    // --- Normalize month start from baseDate ---
    const year = baseDate.getUTCFullYear();
    const month = baseDate.getUTCMonth(); // 0..11
    const monthStart = new Date(Date.UTC(year, month, 1));
    const nextMonth = new Date(Date.UTC(year, month + 1, 1));
    const daysInMonth = Math.round((nextMonth - monthStart) / 86400000);

    // --- Employees in this section ---
    const { data: employees, error: empErr } = await sb
      .from('employees')
      .select('id, full_name, employee_code')
      .eq('tenant_id', window.currentTenantId)
      .eq('section_id', sectionId)
      .order('full_name');
    if (empErr) {
      console.error('[monthly] employees fetch error', empErr);
      if (loader) loader.style.display = 'none';
      host.innerHTML = '<p class="error">Error loading employees.</p>';
      return;
    }

    // --- Shifts for this section (active only) ---
    const { data: shifts } = await sb
      .from('shifts')
      .select('id, shift_code, from_time, to_time')
      .eq('tenant_id', window.currentTenantId)
      .eq('section_id', sectionId)
      .eq('is_active', true);

    // cache shifts for quick lookup
    const shiftsById = new Map((shifts || []).map(s => [s.id, s]));

    // --- Assignments for this month ---
    const { data: rows, error: rowErr } = await sb
      .from('shift_assignments')
      .select('employee_id, shift_id, work_date')
      .eq('tenant_id', window.currentTenantId)
      .eq('section_id', sectionId)
      .gte('work_date', monthStart.toISOString().slice(0, 10))
      .lt('work_date', nextMonth.toISOString().slice(0, 10));
    if (rowErr) {
      console.error('[monthly] assignments fetch error', rowErr);
    }

    // --- Build a lookup of day â†’ shiftCode per employee ---
    const grid = new Map();
    (rows || []).forEach(r => {
      const d = new Date(r.work_date + 'T00:00:00Z');
      const day = d.getUTCDate();
      if (!grid.has(r.employee_id)) grid.set(r.employee_id, new Map());
      const shift = shiftsById.get(r.shift_id);
      grid.get(r.employee_id).set(day, shift?.shift_code || '-¢');
    });

    // --- Render HTML table ---
    const thDays = Array.from({ length: daysInMonth }, (_, i) => `<th>${i + 1}</th>`).join('');
    const head = `<thead><tr><th>Employee</th>${thDays}</tr></thead>`;

    const bodyRows = (employees || []).map(e => {
      const rowMap = grid.get(e.id) || new Map();
      const tds = Array.from({ length: daysInMonth }, (_, i) => {
        const d = i + 1;
        const val = rowMap.get(d) || '';
        return `<td>${val}</td>`;
      }).join('');
      const label = `${e.full_name}${e.employee_code ? ' (' + e.employee_code + ')' : ''}`;
      return `<tr><td>${label}</td>${tds}</tr>`;
    }).join('');

    host.innerHTML = `<table class="monthly-board">${head}<tbody>${bodyRows}</tbody></table>`;

    // Hide loader after successful render
    console.log('[MONTHLY-LOADER] About to hide loader, loader exists:', !!loader);
    if (loader) {
      loader.style.display = 'none';
      console.log('[MONTHLY-LOADER] Loader hidden successfully');
    }
  } catch (err) {
    console.error('[monthly] render error', err);
    if (loader) loader.style.display = 'none';
    host.innerHTML = '<p class="error">Error loading monthly assignments.</p>';
  }
};


// ---- flush any queued early calls now that the real renderer exists ----
(function () {
  const q = window.__rsmMonthlyQueue;
  if (Array.isArray(q) && q.length) {
    const argsList = q.slice();
    q.length = 0;
    Promise.resolve().then(async () => {
      for (const args of argsList) {
        try { await window.renderMonthlyAssignments(...args); }
        catch (e) { console.error("[monthly] queued call failed", e); }
      }
    });
  }
})();

async function refreshMonthlyGridForCurrentMonth() {
  try {
    const sec =
      document.getElementById("section-incharge-select")?.value ||
      document.getElementById("sectionSelect")?.value || "";

    if (!sec) return;

    const now = new Date();
    const ySel = document.getElementById("yearSelect") || document.getElementById("year-select");
    const mSel = document.getElementById("monthSelect") || document.getElementById("month-select");
    const y = parseInt(ySel?.value || now.getUTCFullYear(), 10);
    const m = parseInt(mSel?.value || (now.getUTCMonth() + 1), 10);
    const base = new Date(Date.UTC(y, m - 1, 1));

    await window.renderMonthlyAssignments?.(sec, base);
  } catch (err) {
    console.warn("[monthly] refresh failed", err);
  }
}



/* ====== WIRING your existing controls to the adapter ====== */

// Find controls (works with multiple likely IDs/classes)
function $(ids) {
  for (const sel of ids) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  return null;
}

// ---- Helper: get the front "Section In-charge" <select> no matter which id it has

// ---- Helper: wait until that select exists before running code that uses it
// function whenInchargeSelectReady(fn) {
//   const tryNow = () => {
//     const el = getInchargeSelectEl();
//     if (el) { fn(el); return; }
//     setTimeout(tryNow, 200);
//   };
//   tryNow();
// }


const elIncharge = $(["#section-incharge-select", "#section-incharge-select", "#inchargeSelect", "#sectionIncharge", "select[name='section-incharge']"]);
const elRefresh = $(["#btnRefresh", "#btnRefreshData", "#btn-refresh-data", "#refreshDataBtn", "button[data-action='refresh']"]);
const elSave = $(["#btnSaveShifts", "#btn-save-shifts", "#saveShiftsBtn", "button[data-action='save']"]);
const elWeekSelect = $(["#weekSelect", "select[name='week']"]);
const elInfoBox = $(["#sectionInfo", "#sectionInfoBox"]);
const elGridHost = $(["#shiftGrid", "#grid", "#calendarGrid"]);

// Util: first day (Mon) from a -œWeek X (d-d)- label you already render
// --- Week handling (reads the dropdown) ---
// Week-start = first day shown in the "Week X (d-d)" label, in the selected month
function deriveWeekStartISO() {
  // 1) Hidden override (if you already set it elsewhere)
  const hidden = document.querySelector('#weekStartISO');
  if (hidden?.value) return hidden.value;

  // 2) Get week data from getWeeksOfMonth to handle cross-month weeks
  const weekSel = document.querySelector('#weekSelect') || document.querySelector('#week-select');
  const monthSel = document.querySelector('#monthSelect') || document.querySelector('#month-select');
  const yearSel = document.querySelector('#yearSelect') || document.querySelector('#year-select');

  if (weekSel && monthSel) {
    const now = new Date();
    const year = yearSel ? parseInt(yearSel.value, 10) : now.getFullYear();
    const monthValue = monthSel.value;
    const m1 = parseInt(monthValue, 10); // 1-based month

    const weekIndex = parseInt(weekSel.value, 10);

    // Get the actual weeks data
    if (typeof getWeeksOfMonth === 'function') {
      const weeks = getWeeksOfMonth(year, m1);
      const selectedWeek = weeks.find(w => w.index === weekIndex);

      if (selectedWeek && selectedWeek.days && selectedWeek.days.length > 0) {
        // Get the first day (Monday) of this week
        const firstDay = selectedWeek.days[0];
        const y = String(firstDay.y);
        const m = String(firstDay.m1).padStart(2, '0');
        const d = String(firstDay.d).padStart(2, '0');
        return `${y}-${m}-${d}`;
      }
    }
  }

  // 3) Fallback: current Monday
  const now = new Date();
  const dow = now.getDay();                   // 0..6 (Sun..Sat)
  const diff = (dow === 0 ? -6 : 1 - dow);    // back to Monday
  const monday = new Date(now);
  monday.setDate(now.getDate() + diff);
  return monday.toISOString().slice(0, 10);
}



// --- Local-date helpers (avoid UTC shift) ---
function ymdLocal(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function weekDateLocal(weekStartISO, dayIndex) {
  // Parse the week start as LOCAL date, then add days in LOCAL time
  const [y, m, d] = weekStartISO.split('-').map(Number);
  const base = new Date(y, m - 1, d); // local midnight
  base.setDate(base.getDate() + (Number(dayIndex) || 0));
  return ymdLocal(base); // "YYYY-MM-DD"
}

function renderRosterGrid(data) {
  if (typeof window.buildRosterGrid === 'function') {
    window.buildRosterGrid(data);
    return;
  }
  // Reuse the simple renderer; it needs assignments to preselect
  renderSimpleShiftGrid(data.employees || [], data.shifts || [], data.assignments || [])
}

// Call this before using window.renderMonthlyAssignments
async function waitForMonthlyRenderer(maxMs = 1500) {
  if (typeof window.renderMonthlyAssignments === "function") return;
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    await new Promise(r => setTimeout(r, 20));
    if (typeof window.renderMonthlyAssignments === "function") return;
  }
  // Timed out - we won't throw; callers can decide how to handle
}


async function loadRosterForSelected() {
  const sel = document.querySelector('#section-incharge-select');
  const sectionId = sel?.value;
  const weekStartISO = deriveWeekStartISO();

  if (!sectionId) {
    // Clear the weekly editor + weekly viewer
    renderRosterGrid({ employees: [], shifts: [], assignments: [] });
    // renderAssignmentsViewer([]); // clear weekly saved viewer

    // Clear the monthly table safely (no function call needed)
    const monthlyHost = document.getElementById('monthlyAssignmentsTable');
    if (monthlyHost) monthlyHost.replaceChildren();
    return;
  }

  // 1) Load grid data (employees, shifts, assignments for the week)
  const data = await window.RosterAPI.readSectionRoster({
    section_id: sectionId,
    week_start: weekStartISO
  });

  // 2) Paint the interactive grid you edit
  renderRosterGrid(data);

  // 3) Paint the "Saved (this week)" viewer (fresh from DB)
  await refreshSavedForWeek(sectionId, weekStartISO);

  // 4) Paint the Monthly board for the month chosen in the dropdowns
  //    (ensure the monthly renderer exists first)
  await waitForMonthlyRenderer();

  const yEl = document.getElementById("yearSelect") || document.getElementById("year-select");
  const mEl = document.getElementById("monthSelect") || document.getElementById("month-select");
  const now = new Date();
  const y = parseInt(yEl?.value || now.getUTCFullYear(), 10);
  const m = parseInt(mEl?.value || (now.getUTCMonth() + 1), 10);
  const base = new Date(Date.UTC(y, m - 1, 1));

  if (typeof window.renderMonthlyAssignments === "function") {
    await window.renderMonthlyAssignments(sectionId, base);
  } else {
    // Fallback: clear the host if the renderer still isn-™t ready for some reason
    const monthlyHost = document.getElementById('monthlyAssignmentsTable');
    if (monthlyHost) monthlyHost.replaceChildren();
  }
}


async function refreshSavedForWeek(sectionId, weekStartISO) {
  const start = new Date(weekStartISO);
  const end = new Date(start);
  end.setDate(start.getDate() + 7); // exclusive

  const { data: weekRows, error } = await sb
    .from('shift_assignments')
    .select('employee_id, shift_id, work_date')
    .eq('tenant_id', window.currentTenantId)
    .eq('section_id', sectionId)
    .gte('work_date', start.toISOString().slice(0, 10))
    .lt('work_date', end.toISOString().slice(0, 10))
    .order('work_date');
  if (error) { console.warn('[refreshSavedForWeek] error', error); }

  //   renderAssignmentsViewer(weekRows || []);
}





// If your grid already has a collector, prefer it. Otherwise, we read checkboxes from the fallback table.
// If your grid already has a collector, prefer it. Otherwise, read from our <select>s.
// Collect ALL per-day selections from the simple weekly grid
// Collect ALL per-day selections from the simple weekly grid
// Collect ALL per-day selections from the simple weekly grid
// Collect weekly selections from the grid (one select per day per employee)
function collectRosterGridForSave(weekStartISO) {
  const host = document.getElementById("shift-grid-container");
  if (!host) return [];

  const selects = host.querySelectorAll("select.day-shift");
  console.log("[collect] found day selects:", selects.length);

  const rows = [];
  const start = new Date(weekStartISO);

  selects.forEach(sel => {
    // be extra defensive reading the value
    const raw = sel.value ?? sel.options?.[sel.selectedIndex]?.value ?? "";
    const sid = String(raw).trim();
    const empId = sel.getAttribute("data-emp") || sel.dataset.emp;
    const dayIdx = Number(sel.getAttribute("data-day") || sel.dataset.day);

    // Log each select so you can see what-™s going on
    if (!sid) {
      // Uncomment this if you want to see all empties:
      // console.log("[collect] empty select -> emp:", empId, "dayIdx:", dayIdx);
      return; // skip blanks
    }

    const d = new Date(start);
    d.setDate(start.getDate() + dayIdx);

    // local YYYY-MM-DD (not UTC) so dates don-™t shift a day
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const ymd = `${y}-${m}-${day}`;

    rows.push({
      employee_id: empId,
      shift_id: sid,
      work_date: ymd
    });
  });

  console.log("[collect] produced", rows.length, "rows");
  if (rows.length) console.table(rows);
  return rows;
}






// Render saved assignments in a simple table
// function ensureSavedAssignmentsHost() {
//   // Try to find an existing host
//   let host = document.getElementById('saved-assignments');
//   if (host) return host;

//   // Create a host right after the weekly grid if not present
//   const grid =
//     document.getElementById('shift-grid-container') ||
//     document.querySelector('#shiftGrid') ||
//     document.querySelector('#calendarGrid');

//   const parent = grid?.parentNode || document.body;

//   const h3 = document.createElement('h3');
//   h3.textContent = 'Saved Assignments';
//   host = document.createElement('div');
//   host.id = 'saved-assignments';

//   if (grid && grid.nextSibling) {
//     parent.insertBefore(h3, grid.nextSibling);
//     parent.insertBefore(host, h3.nextSibling);
//   } else {
//     parent.appendChild(h3);
//     parent.appendChild(host);
//   }
//   return host;
// }

function redirectBasedOnRole(forceRedirect = false) {
  const currentPath = window.location.pathname;
  const currentPage = currentPath.split('/').pop() || 'index.html';

  console.log('[REDIRECT] Current role:', window.currentRole, 'Current page:', currentPage, 'Force:', forceRedirect);

  if (!window.currentRole) return;

  // Check if we've already redirected this session
  const hasRedirected = sessionStorage.getItem('hasRedirectedAfterLogin');

  if (hasRedirected && !forceRedirect) {
    console.log('[REDIRECT] Already redirected this session, allowing free navigation');
    return;
  }

  const redirectRules = {
    'SUPERADMIN': 'admin.html',
    'ADMIN': 'admin.html',
    'SECTION_MASTER': 'section.html',
    'EMPLOYEE': 'section.html'
  };

  const targetPage = redirectRules[window.currentRole];

  if (!targetPage || currentPage === targetPage) {
    // Mark as redirected even if already on correct page
    sessionStorage.setItem('hasRedirectedAfterLogin', 'true');
    return;
  }

  console.log('[REDIRECT] Redirecting', window.currentRole, 'to', targetPage);

  // Mark that we've done the initial redirect
  sessionStorage.setItem('hasRedirectedAfterLogin', 'true');

  setTimeout(() => {
    window.location.href = targetPage;
  }, 100);
}

// ======== MONTHLY GRID (section x employees x days) ========
window.renderMonthlyGrid = function renderMonthlyGrid({ rows, monthStart }) {
  const host = document.getElementById("monthly-grid");
  if (!host) return;

  const start = new Date(monthStart);
  const daysInMonth = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();

  // Unique employees (sorted by section then name)
  const empMap = new Map(); // id -> { id, name, section }
  (rows || []).forEach(r => {
    const id = r.employee_id;
    if (!empMap.has(id)) {
      empMap.set(id, {
        id,
        name: r.employee_name || id,
        section: r.section_code || ""
      });
    }
  });
  const emps = Array.from(empMap.values())
    .sort((a, b) =>
      (a.section || '').localeCompare(b.section || '') ||
      a.name.localeCompare(b.name)
    );

  // Index by (emp, day) -> shift_code
  const byEmpDay = new Map();
  (rows || []).forEach(r => {
    const day = Number(String(r.work_date).slice(-2));
    byEmpDay.set(`${r.employee_id}|${day}`, r.shift_code || "");
  });

  // Build table
  let html = `<table class="simple-grid monthly"><thead><tr><th>Section</th><th>Employee</th>`;
  for (let d = 1; d <= daysInMonth; d++) html += `<th>${d}</th>`;
  html += `</tr></thead><tbody>`;

  emps.forEach(emp => {
    html += `<tr><td>${emp.section || "-"}</td><td>${emp.name}</td>`;
    for (let d = 1; d <= daysInMonth; d++) {
      const code = byEmpDay.get(`${emp.id}|${d}`) || "";
      html += `<td>${code}</td>`;
    }
    html += `</tr>`;
  });

  html += `</tbody></table>`;
  host.innerHTML = html;
};


/**
 * Renders a compact, read-only weekly view of saved assignments.
 * @param {Array} assignments - [{ employee_id, shift_id, work_date }]
 * @param {Array} employees   - can be [{id,name,code}] OR [{id,full_name,employee_code}]
 * @param {Array} shifts      - [{id,shift_code,from_time,to_time}]
 * @param {string} weekStartISO - "YYYY-MM-DD"
 */
// function renderAssignmentsViewer(assignments, employees, shifts, weekStartISO) {
// //   const host = ensureSavedAssignmentsHost(); // never null now

//   // Normalize employees so either shape works
//   const emps = (employees || []).map(e => ({
//     id: e.id,
//     name: (e.full_name || e.name || '').trim(),
//     code: (e.employee_code || e.code || '').trim()
//   }));

//   // Quick lookups
//   const empName = Object.fromEntries(emps.map(e => [e.id, e.name + (e.code ? ` (${e.code})` : '')]));
//   const shiftCode = Object.fromEntries((shifts || []).map(s => [s.id, s.shift_code || '']));

//   if (!assignments || !assignments.length) {
//     host.innerHTML = `<div class="muted">No assignments saved yet for this week.</div>`;
//     return;
//   }

//   // Build a simple table
//   let html = `<table class="saved-week"><thead><tr>
//     <th>Employee</th><th>Date</th><th>Shift</th>
//   </tr></thead><tbody>`;

//   assignments
//     .slice()
//     .sort((a, b) => (a.work_date < b.work_date ? -1 : a.work_date > b.work_date ? 1 : 0))
//     .forEach(a => {
//       html += `<tr>
//         <td>${empName[a.employee_id] || a.employee_id}</td>
//         <td>${a.work_date}</td>
//         <td>${shiftCode[a.shift_id] || a.shift_id}</td>
//       </tr>`;
//     });

//   html += `</tbody></table>`;
//   host.innerHTML = html;
// }

// --- helpers for monthly view ---
function _iso(d) { return new Date(d).toISOString().slice(0, 10); }
function _getMonthRangeFromCurrentWeek() {
  // Use current week (Mon) to decide which month to render
  const mondayISO = deriveWeekStartISO();        // you already have this
  const d = new Date(mondayISO);
  const year = d.getFullYear();
  const month = d.getMonth();                    // 0..11
  const monthStart = new Date(Date.UTC(year, month, 1));
  const nextMonthStart = new Date(Date.UTC(year, month + 1, 1));
  const daysInMonth = Math.floor((nextMonthStart - monthStart) / 86400000);
  return { year, month, monthStart, nextMonthStart, daysInMonth };
}

// Renders the "Monthly Assignments" grid for ALL employees (all sections) in this tenant
async function renderMonthlyAssignmentsForTenant() {
  const host = document.getElementById("monthlyAssignments");
  if (!host || !window.currentTenantId) return;

  host.innerHTML = ""; // clear

  const { monthStart, nextMonthStart, daysInMonth } = _getMonthRangeFromCurrentWeek();

  // 1) employees (all active/any status; feel free to filter if you want)
  const { data: employees, error: empErr } = await sb
    .from("employees")
    .select("id, full_name, employee_code")
    .eq("tenant_id", window.currentTenantId)
    .order("full_name");

  if (empErr) { console.warn("[monthly] employees error", empErr); return; }

  // 2) shifts (so we can show shift_code in cells)
  const { data: shifts, error: shErr } = await sb
    .from("shifts")
    .select("id, shift_code")
    .eq("tenant_id", window.currentTenantId);

  if (shErr) { console.warn("[monthly] shifts error", shErr); return; }
  const shiftCodeById = new Map((shifts || []).map(s => [s.id, s.shift_code || ""]));

  // 3) assignments for the whole month (all sections)
  const { data: rows, error: asgErr } = await sb
    .from("shift_assignments")
    .select("employee_id, shift_id, work_date")
    .eq("tenant_id", window.currentTenantId)
    .gte("work_date", _iso(monthStart))
    .lt("work_date", _iso(nextMonthStart));

  if (asgErr) { console.warn("[monthly] assignments error", asgErr); return; }

  // Build lookup: empId -> dayNumber -> shift_code
  const byEmpDay = new Map();
  (rows || []).forEach(r => {
    const day = new Date(r.work_date + "T00:00:00Z").getUTCDate(); // 1..31
    if (!byEmpDay.has(r.employee_id)) byEmpDay.set(r.employee_id, new Map());
    byEmpDay.get(r.employee_id).set(day, shiftCodeById.get(r.shift_id) || "");
  });

  // ----- Paint the table -----
  const table = document.createElement("table");
  table.className = "simple-grid monthly-grid";

  const thead = document.createElement("thead");
  const htr = document.createElement("tr");
  const th0 = document.createElement("th"); th0.textContent = "Employee"; htr.appendChild(th0);
  for (let d = 1; d <= daysInMonth; d++) {
    const th = document.createElement("th");
    th.textContent = String(d);
    htr.appendChild(th);
  }
  thead.appendChild(htr);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  (employees || []).forEach(emp => {
    const tr = document.createElement("tr");
    const tdName = document.createElement("td");
    tdName.textContent = `${emp.full_name || ""}${emp.employee_code ? " (" + emp.employee_code + ")" : ""}`;
    tr.appendChild(tdName);

    const rowMap = byEmpDay.get(emp.id) || new Map();
    for (let d = 1; d <= daysInMonth; d++) {
      const td = document.createElement("td");
      const code = rowMap.get(d) || "";      // show shift code if present
      td.textContent = code;                  // leave empty if no assignment
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  host.appendChild(table);
}


// Render a monthly assignments grid (all employees across sections)
// Render a monthly assignments grid (all employees across sections)



// Keep the -œsection info- pane in sync (optional)
function paintSectionInfo(text) {
  if (elInfoBox) elInfoBox.value = text || "";
}

// Save current grid
// Save current grid
async function saveRosterForSelected() {
  try {
    const sel = document.querySelector('#section-incharge-select') || document.querySelector('#section_incharge_select');
    const sectionId = sel?.value;
    if (!sectionId) return alert("Please select a Section");

    const weekStartISO = deriveWeekStartISO();
    const assignments = collectRosterGridForSave(weekStartISO);

    console.log("[SAVE] Section:", sectionId, "Week start:", weekStartISO);
    console.log("[SAVE] Assignments to upsert (count =", assignments.length, "):");
    console.table(assignments);

    // Warn if trying to save with no assignments
    if (!assignments || assignments.length === 0) {
      const confirmClear = confirm(
        "You haven't selected any shifts.\n\n" +
        "This will CLEAR all existing shift assignments for this week.\n\n" +
        "Do you want to continue?"
      );
      if (!confirmClear) {
        console.log("[SAVE] User cancelled save with no assignments");
        return;
      }
    }

    const res = await window.RosterAPI.saveSectionRoster({
      section_id: sectionId,
      week_start: weekStartISO,
      assignments
    });

    // 1) Re-read the week we just saved, so the weekly "Saved Assignments" panel is accurate
    const verify = await window.RosterAPI.readSectionRoster({
      section_id: sectionId,
      week_start: weekStartISO
    });
    console.log("[SAVE] Upsert result:", {
      ok: true,
      upserted: assignments?.length || 0,
      verify_count: verify.assignments?.length || 0,
      rows: verify.assignments || []
    });

    // 2) Paint the weekly viewer if the painter exists
    // if (typeof window.renderAssignmentsViewer === "function") {
    //   window.renderAssignmentsViewer(verify.assignments || []);
    // }

    // 3) Also refresh the monthly grid for this section
    await refreshMonthlyViewer(sectionId);

    // Reload the roster to show updated data
    await loadRosterForSelected();

    // Repaint monthly table for the month the Section Master selected
    const s =
      document.getElementById("section-incharge-select")?.value ||
      document.getElementById("sectionSelect")?.value || "";
    if (s) {
      const now = new Date();
      const ySel = document.getElementById("yearSelect") || document.getElementById("year-select");
      const mSel = document.getElementById("monthSelect") || document.getElementById("month-select");
      const y = parseInt(ySel?.value || now.getUTCFullYear(), 10);
      const m = parseInt(mSel?.value || (now.getUTCMonth() + 1), 10);
      const base = new Date(Date.UTC(y, m - 1, 1));
      await window.renderMonthlyAssignments?.(s, base);
    }

    console.log("[SAVE] ✓ Shifts saved successfully");
    alert("Shifts saved successfully!");

  } catch (err) {
    console.error("[SAVE] FAILED:", err);

    // More detailed error message
    let errorMsg = "Failed to save shifts:\n\n";

    if (err.message?.includes("permission")) {
      errorMsg += "You don't have permission to modify this section.\n";
      errorMsg += "Please contact your administrator if you believe this is an error.";
    } else if (err.message?.includes("duplicate key")) {
      errorMsg += "Duplicate entry detected. Please try again.";
    } else {
      errorMsg += err.message || err;
    }

    console.error("[SAVE] Error details:", {
      message: err.message,
      hint: err.hint,
      details: err.details,
      code: err.code,
      stack: err.stack
    });

    alert(errorMsg);

    // Don't reload the grid on error - keep current state
    return;
  }
}



// Wire events (does nothing if the element doesn-™t exist)
elIncharge && elIncharge.addEventListener("change", loadRosterForSelected);
elRefresh && (elRefresh.onclick = loadRosterForSelected);
elSave && (elSave.onclick = saveRosterForSelected);

// Auto-load once (after login/role hydration)
if (document.readyState === "complete") {
  setTimeout(loadRosterForSelected, 200);
} else {
  window.addEventListener("load", () => setTimeout(loadRosterForSelected, 200));
}


/* ------------------ 2) Role-gated UI helpers ------------------ */
function showProvisionBoxes() {
  const isSuper = window.currentRole === "SUPERADMIN";
  const isAdmin = isSuper || window.currentRole === "ADMIN";
  const adminBox = document.getElementById("createAdminBox");
  const empBox = document.getElementById("createEmployeeBox");
  if (adminBox) adminBox.style.display = isSuper ? "block" : "none";
  if (empBox) empBox.style.display = isAdmin ? "block" : "none";
  console.log("[provision-ui] role =", window.currentRole, "tenant =", window.currentTenantId);
}

// --- Robust role-gated visibility for Create Admin / Create Employee boxes ---
window.showProvisionBoxes = function showProvisionBoxes() {
  const role = window.currentRole;
  const isSuper = role === "SUPERADMIN";
  const isAdmin = isSuper || role === "ADMIN";

  const adminBox = document.getElementById("createAdminBox");
  const empBox = document.getElementById("createEmployeeBox");
  const userMgmtSection = document.getElementById("userManagementSection");

  // Helper to unhide an element regardless of prior inline style or classes
  const unhide = (el, shouldShow) => {
    if (!el) return;
    // Remove common hiding classes if present
    el.classList?.remove("hidden", "d-none", "visually-hidden");
    // Remove 'hidden' attribute if present
    if (el.hasAttribute?.("hidden")) el.removeAttribute("hidden");
    // If a parent is hidden via style, unhide parents one level up (just in case)
    const parent = el.parentElement;
    if (parent && (parent.style?.display === "none" || parent.hasAttribute?.("hidden"))) {
      parent.style.display = "";
      parent.removeAttribute?.("hidden");
      parent.classList?.remove("hidden", "d-none", "visually-hidden");
    }
    // Finally control this element
    el.style.display = shouldShow ? "" : "none";
  };

  // Show entire User Management section only for SUPERADMIN
  unhide(userMgmtSection, isSuper);

  // SUPERADMIN sees Create Admin + Create Employee
  unhide(adminBox, isSuper);
  // ADMIN and SUPERADMIN see Create Employee
  unhide(empBox, isAdmin);

  // ADMIN and SUPERADMIN see Audit Logs button
  const auditLogsBtn = document.getElementById("btnAuditLogs");
  unhide(auditLogsBtn, isAdmin);

  console.log("[provision-ui] role =", role, "tenant =", window.currentTenantId,
    "adminBox:", !!adminBox, "empBox:", !!empBox, "userMgmtSection:", !!userMgmtSection);
};

// Call after role is hydrated (guarded)
window.showProvisionBoxes?.();
window.toggleAdminDashboard?.();
window.bootAdminArea?.();




/* ------------------ 3) Auth flows ------------------ */
// LOGIN
document.getElementById("login-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();

  // Prevent double submission
  if (isLoggingIn) {
    console.log('[LOGIN] Login already in progress...');
    return;
  }

  isLoggingIn = true;
  let fallbackTimeout = null;

  try {
    // Show loading state immediately
    showAuthSpinner("Signing you in...");

    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-pass").value;

    if (!email || !password) {
      hideAuthSpinner();
      isLoggingIn = false;
      alert("Please enter both email and password");
      return;
    }

    // Add timeout protection for sign-in
    const signInPromise = sb.auth.signInWithPassword({ email, password });
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Sign-in timeout after 10 seconds')), 10000)
    );

    const { data, error } = await Promise.race([signInPromise, timeoutPromise]);

    if (error) {
      console.log("[LOGIN] failed:", error.message);
      hideAuthSpinner();
      isLoggingIn = false;
      alert("Login failed: " + error.message);
      return;
    }

    // Update spinner message for successful login
    showAuthSpinner("Setting up your account...");

    // Force password reset check
    const { data: { user } } = await sb.auth.getUser();
    const forceReset = user?.user_metadata?.force_password_reset;

    if (forceReset) {
      hideAuthSpinner();
      const newPassword = prompt("Your account requires a new password. Enter a new one:");
      if (!newPassword) {
        alert("Password change cancelled. Please set a new password to continue.");
        await sb.auth.signOut();
        hideAuthSpinner();
        isLoggingIn = false;
        return;
      }

      showAuthSpinner("Updating password...");
      const { error: updErr } = await sb.auth.updateUser({
        password: newPassword,
        data: { force_password_reset: false }
      });

      if (updErr) {
        hideAuthSpinner();
        isLoggingIn = false;
        alert("Failed to update password: " + updErr.message);
        await sb.auth.signOut();
        return;
      }

      hideAuthSpinner();
      isLoggingIn = false;
      alert("Password updated. Please log in again.");
      await sb.auth.signOut();
      return;
    }

    // Continue with existing login flow
    showAuthSpinner("Loading your dashboard...");

    // Set a fallback timeout in case dashboard loading hangs
    fallbackTimeout = setTimeout(() => {
      console.warn('[LOGIN] Dashboard loading timeout, redirecting to admin...');
      hideAuthSpinner();
      window.location.href = 'admin.html';
    }, 8000);

    await hydrateTenantAndRole();

    if (document.getElementById("section-incharge-select")) {
      await populateFrontInchargeSelect();
    }

    await loadRosterForSelected();
    await refreshMonthlyGridForCurrentMonth();
    window.showProvisionBoxes?.();
    window.toggleAdminDashboard?.();
    await window.bootAdminArea?.();
    await window.populateAdminDropdowns?.();
    await maybeAcceptInvite();
    updateAuthUI();

    // Clear the fallback since we made it this far
    if (fallbackTimeout) {
      clearTimeout(fallbackTimeout);
      fallbackTimeout = null;
    }

    // Use forceRedirect = true for actual login
    redirectBasedOnRole(true);

  } catch (e) {
    console.error("[LOGIN] post-login setup failed:", e);
    hideAuthSpinner();
    isLoggingIn = false;
    alert("Login error: " + e.message + ". Redirecting...");
    // pick a safe default if role couldn't be determined
    setTimeout(() => {
      window.location.href = 'admin.html';
    }, 500);
  } finally {
    // Always clear timeout and hide spinner
    if (fallbackTimeout) {
      clearTimeout(fallbackTimeout);
    }
    hideAuthSpinner();
    // Reset flag after a delay (redirect will happen if successful)
    setTimeout(() => {
      isLoggingIn = false;
    }, 1000);
  }
});

// SIGN UP (creates a restaurant)
document.getElementById("signup-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fullName = document.getElementById("signup-fullname").value.trim();
  const email = document.getElementById("signup-email").value.trim();
  const password = document.getElementById("signup-pass").value;
  const tenantName = document.getElementById("tenant-name").value.trim();

  const { error: e1 } = await sb.auth.signUp({
    email, password,
    options: { data: { full_name: fullName } }
  });
  if (e1) return alert("Sign up failed: " + e1.message);

  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    alert("Check your email to confirm, then log in.");
    return;
  }

  const { data: tenantId, error: e2 } = await sb.rpc("create_tenant", { p_name: tenantName });
  if (e2) return alert("Create tenant failed: " + e2.message);

  window.currentTenantId = tenantId;
  await hydrateTenantAndRole();
  window.showProvisionBoxes?.();
  window.toggleAdminDashboard?.();
  await window.bootAdminArea?.();
  await window.populateAdminDropdowns?.();
  updateAuthUI();
  alert("Tenant created. You are SUPERADMIN.");

  // CHANGED: Use forceRedirect = true for actual signup
  redirectBasedOnRole(true);
});

// LOGOUT
document.getElementById("btn-logout")?.addEventListener("click", async () => {
  try {
    // Show loading state immediately
    showAuthSpinner("Signing you out...");

    // Add a small delay to ensure spinner is visible
    await new Promise(resolve => setTimeout(resolve, 300));

    // Use centralized logout
    await performLogout();

  } catch (error) {
    console.error("[LOGOUT] Error:", error);
    hideAuthSpinner();
    alert("An error occurred while signing out. Redirecting to login...");
    window.location.href = '/login.html';
  }
});

function _uniqTruthyBy(arr, key) {
  const seen = new Set();
  return (arr || [])
    .filter(r => r && r[key] && String(r[key]).trim() !== "")
    .filter(r => { const k = String(r[key]).trim(); if (seen.has(k)) return false; seen.add(k); return true; });
}

// ---- Local date helpers (avoid UTC shift) ----
function dateFromYMDLocal(ymd) {
  // ymd like "2025-09-12" => local date (midnight local)
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}
function addDaysLocal(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}


// function getInchargeSelectEl() {
//   return document.getElementById('section_incharge_select') ||
//          document.getElementById('section-incharge-select') ||
//          document.getElementById('sectionInchargeSelect');
// }

// Front UI: populate the "Section In-charge" select with sections this tenant has.
async function populateFrontInchargeSelect() {
  if (!window.currentTenantId) return;

  const sel = getInchargeSelectEl();
  if (!sel) { console.warn('[front] no Section In-charge <select> found'); return; }

  // Fetch sections with store information
  const { data, error } = await sb
    .from('sections')
    .select('id, section_code, section_name, store_id, stores(store_code, store_name)')
    .eq('tenant_id', window.currentTenantId)
    .eq('is_active', true)
    .order('section_code');

  if (error) { console.error('[front] sections error', error); return; }

  sel.innerHTML = '';
  const ph = document.createElement('option');
  ph.value = '';
  ph.textContent = '- Select a Section -';
  sel.appendChild(ph);

  // Store section data globally for later reference
  window.sectionsData = {};

  (data || []).forEach(sec => {
    const o = document.createElement('option');
    o.value = sec.id; // UUID is what the roster loader expects
    o.textContent = sec.section_name
      ? `${sec.section_code} - ${sec.section_name}`
      : sec.section_code;

    // Store section data including store info
    window.sectionsData[sec.id] = {
      section_code: sec.section_code,
      section_name: sec.section_name,
      store_code: sec.stores?.store_code || '',
      store_name: sec.stores?.store_name || ''
    };

    sel.appendChild(o);
  });

  console.log('[front] sections painted:', sel.options.length);
}



window.populateSectionStoreCodes = async function populateSectionStoreCodes() {
  const { data, error } = await sb.from('stores')
    .select('store_code')
    .eq('tenant_id', window.currentTenantId)
    .eq('is_active', true)
    .order('store_code');
  if (error) { console.error('[populateSectionStoreCodes] fetch error', error); return; }
  console.log('[populateSectionStoreCodes] raw:', data);
  const rows = _uniqTruthyBy(data, 'store_code');
  const sel = document.getElementById('section_store_code');
  if (!sel) return;
  sel.innerHTML = `<option value="">- Select store for section -</option>` +
    rows.map(s => `<option value="${s.store_code}">${s.store_code}</option>`).join('');
};

window.populateEmployeeCodeDropdowns = async function populateEmployeeCodeDropdowns() {
  const [stores, sections] = await Promise.all([
    sb.from('stores').select('store_code').eq('tenant_id', window.currentTenantId).eq('is_active', true).order('store_code'),
    sb.from('sections').select('section_code').eq('tenant_id', window.currentTenantId).eq('is_active', true).order('section_code'),
  ]);
  if (stores.error) console.error('[populateEmployeeCodeDropdowns] stores error', stores.error);
  if (sections.error) console.error('[populateEmployeeCodeDropdowns] sections error', sections.error);
  console.log('[populateEmployeeCodeDropdowns] stores raw:', stores.data);
  console.log('[populateEmployeeCodeDropdowns] sections raw:', sections.data);

  const sRows = _uniqTruthyBy(stores.data, 'store_code');
  const cRows = _uniqTruthyBy(sections.data, 'section_code');

  const storeSel = document.getElementById('emp_store_id_admin');
  const secSel = document.getElementById('emp_section_id_admin');
  if (storeSel) storeSel.innerHTML = `<option value="">- Select employee's store -</option>` +
    sRows.map(s => `<option value="${s.store_code}">${s.store_code}</option>`).join('');
  if (secSel) secSel.innerHTML = `<option value="">- Select employee's section -</option>` +
    cRows.map(s => `<option value="${s.section_code}">${s.section_code}</option>`).join('');
};

window.populateInchargeDropdowns = async function populateInchargeDropdowns() {
  const [stores, sections, employees] = await Promise.all([
    sb.from('stores').select('store_code').eq('tenant_id', window.currentTenantId).eq('is_active', true).order('store_code'),
    sb.from('sections').select('section_code').eq('tenant_id', window.currentTenantId).eq('is_active', true).order('section_code'),
    sb.from('employees').select('employee_code, full_name').eq('tenant_id', window.currentTenantId).order('full_name'),
  ]);
  if (stores.error) console.error('[populateInchargeDropdowns] stores error', stores.error);
  if (sections.error) console.error('[populateInchargeDropdowns] sections error', sections.error);
  if (employees.error) console.error('[populateInchargeDropdowns] employees error', employees.error);
  console.log('[populateInchargeDropdowns] stores raw:', stores.data);
  console.log('[populateInchargeDropdowns] sections raw:', sections.data);
  console.log('[populateInchargeDropdowns] employees raw:', employees.data);

  const sStore = _uniqTruthyBy(stores.data, 'store_code');
  const sSect = _uniqTruthyBy(sections.data, 'section_code');
  const sEmp = (employees.data || []).filter(e => e && e.employee_code && String(e.employee_code).trim() !== "");

  const elStore = document.getElementById('sm_store_code');
  const elSection = document.getElementById('sm_section_code');
  const elEmp = document.getElementById('sm_employee_code');
  if (elStore) elStore.innerHTML = `<option value="">- Select store -</option>` +
    sStore.map(s => `<option value="${s.store_code}">${s.store_code}</option>`).join('');
  if (elSection) elSection.innerHTML = `<option value="">- Select section to assign -</option>` +
    sSect.map(s => `<option value="${s.section_code}">${s.section_code}</option>`).join('');
  if (elEmp) elEmp.innerHTML = `<option value="">- Select employee as in-charge -</option>` +
    sEmp.map(e => `<option value="${e.employee_code}">${e.full_name || e.employee_code} (${e.employee_code})</option>`).join('');
};

window.populateShiftSectionCodes = async function populateShiftSectionCodes() {
  const { data, error } = await sb.from('sections')
    .select('section_code')
    .eq('tenant_id', window.currentTenantId)
    .eq('is_active', true)
    .order('section_code');
  if (error) { console.error('[populateShiftSectionCodes] fetch error', error); return; }
  console.log('[populateShiftSectionCodes] raw:', data);
  const rows = _uniqTruthyBy(data, 'section_code');
  const sel = document.getElementById('shift_section_code');
  if (sel) sel.innerHTML = `<option value="">- Select section for shift -</option>` +
    rows.map(s => `<option value="${s.section_code}">${s.section_code}</option>`).join('');
};

// === OPTIMISTIC OPTION + REFRESH HELPERS =========================
function addOptionIfMissing(selectEl, value, label = value) {
  if (!selectEl || !value) return;
  const v = String(value);
  let exists = false;
  for (const o of selectEl.options) {
    if (String(o.value) === v) { exists = true; break; }
  }
  if (!exists) {
    const opt = document.createElement('option');
    opt.value = v; opt.textContent = label || v;
    // insert after placeholder if first option is empty
    if (selectEl.options.length && selectEl.options[0].value === "") {
      selectEl.insertBefore(opt, selectEl.options[1] || null);
    } else {
      selectEl.appendChild(opt);
    }
  }
  selectEl.value = v;
}

async function refreshAllAfterStoreCreate(code) {
  // optimistic UI
  addOptionIfMissing(document.getElementById('section_store_code'), code);
  //   addOptionIfMissing(document.getElementById('emp_store_id_admin'), code);
  addOptionIfMissing(document.getElementById('sm_store_code'), code);
  // server truth
  await window.populateSectionStoreCodes?.();
  await window.populateEmployeeCodeDropdowns?.();
  await window.populateInchargeDropdowns?.();
}

async function refreshAllAfterSectionCreate(secCode) {
  //   addOptionIfMissing(document.getElementById('emp_section_id_admin'), secCode);
  addOptionIfMissing(document.getElementById('sm_section_code'), secCode);
  addOptionIfMissing(document.getElementById('shift_section_code'), secCode);
  await window.populateEmployeeCodeDropdowns?.();
  await window.populateInchargeDropdowns?.();
  await window.populateShiftSectionCodes?.();
}

async function refreshAllAfterEmployeeCreate(empCode, fullName) {
  addOptionIfMissing(
    document.getElementById('sm_employee_code'),
    empCode,
    `${fullName || empCode} (${empCode})`
  );
  await window.populateInchargeDropdowns?.();
}

let __realtimeChannel;

function showSpinner() {
  document.getElementById("auth-spinner")?.classList.remove("hidden");
}
function hideSpinner() {
  document.getElementById("auth-spinner")?.classList.add("hidden");
}

async function wireRealtimeDropdownUpdates() {
  if (!window.currentTenantId) return;
  if (__realtimeChannel) { try { await sb.removeChannel(__realtimeChannel); } catch (_) { } }

  __realtimeChannel = sb.channel('admin-dropdowns');

  // When a STORE changes, refresh lists that use store_code
  __realtimeChannel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'stores', filter: `tenant_id=eq.${window.currentTenantId}` },
    async (_payload) => {
      await window.populateSectionStoreCodes?.();
      await window.populateEmployeeCodeDropdowns?.();
      await window.populateInchargeDropdowns?.();
      // stores don-™t affect which sections a section master owns, so no SM dropdown refresh here
    }
  );

  // When a SECTION changes, refresh lists that use section_code
  __realtimeChannel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'sections', filter: `tenant_id=eq.${window.currentTenantId}` },
    async (_payload) => {
      await window.populateEmployeeCodeDropdowns?.();
      await window.populateInchargeDropdowns?.();
      await window.populateShiftSectionCodes?.();
      // refresh the Section-Master front UI selector as sections change
      await window.populateFrontInchargeSelect?.();
    }
  );

  // When an EMPLOYEE changes, refresh incharge employee dropdown
  __realtimeChannel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'employees', filter: `tenant_id=eq.${window.currentTenantId}` },
    async (_payload) => {
      await window.populateInchargeDropdowns?.();
      // employees can be (un)assigned as in-charge; keep SM selector fresh too
      await window.populateSMSectionSelect?.();
    }
  );

  // When a SECTION_MASTER mapping changes, refresh the Section-Master selector
  __realtimeChannel.on(
    'postgres_changes',
    { event: '*', schema: 'public', table: 'section_masters', filter: `tenant_id=eq.${window.currentTenantId}` },
    async (_payload) => {
      await window.populateSMSectionSelect?.();
    }
  );




  await __realtimeChannel.subscribe((status) => {
    console.log('[realtime] status:', status);
  });
}

// === ADMIN LIST REALTIME UPDATES ============================
// Separate channel for admin dashboard list updates
// Listens for UPDATE and DELETE events to refresh lists in real-time
let __adminUpdatesChannel;

async function wireAdminListUpdates() {
  if (!window.currentTenantId) return;
  if (__adminUpdatesChannel) {
    try {
      await sb.removeChannel(__adminUpdatesChannel);
    } catch (_) { }
  }

  __adminUpdatesChannel = sb.channel('admin-list-updates');

  // EMPLOYEES: Listen for UPDATE and DELETE events
  __adminUpdatesChannel.on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'employees',
      filter: `tenant_id=eq.${window.currentTenantId}`
    },
    (payload) => {
      console.log('[realtime:employees] Event:', payload.eventType, payload);
      if (payload.eventType === 'UPDATE' || payload.eventType === 'DELETE') {
        // Refresh employee list if the function exists (admin.html)
        if (typeof window.refreshEmployeeList === 'function') {
          window.refreshEmployeeList();
        }
      }
    }
  );

  // STORES: Listen for UPDATE and DELETE events
  __adminUpdatesChannel.on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'stores',
      filter: `tenant_id=eq.${window.currentTenantId}`
    },
    (payload) => {
      console.log('[realtime:stores] Event:', payload.eventType, payload);
      if (payload.eventType === 'UPDATE' || payload.eventType === 'DELETE') {
        // Refresh store list if the function exists (admin.html)
        if (typeof window.refreshStoreList === 'function') {
          window.refreshStoreList();
        }
      }
    }
  );

  // SECTIONS: Listen for UPDATE and DELETE events
  __adminUpdatesChannel.on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'sections',
      filter: `tenant_id=eq.${window.currentTenantId}`
    },
    (payload) => {
      console.log('[realtime:sections] Event:', payload.eventType, payload);
      if (payload.eventType === 'UPDATE' || payload.eventType === 'DELETE') {
        // Refresh section list if the function exists (admin.html)
        if (typeof window.refreshSectionList === 'function') {
          window.refreshSectionList();
        }
      }
    }
  );

  // SHIFTS: Listen for UPDATE and DELETE events
  __adminUpdatesChannel.on(
    'postgres_changes',
    {
      event: '*',
      schema: 'public',
      table: 'shifts',
      filter: `tenant_id=eq.${window.currentTenantId}`
    },
    (payload) => {
      console.log('[realtime:shifts] Event:', payload.eventType, payload);
      if (payload.eventType === 'UPDATE' || payload.eventType === 'DELETE') {
        // Refresh shift list if the function exists (admin.html)
        if (typeof window.refreshShiftList === 'function') {
          window.refreshShiftList();
        }
      }
    }
  );

  await __adminUpdatesChannel.subscribe((status) => {
    console.log('[realtime:admin-lists] status:', status);
  });
}

// Make function globally available
window.wireAdminListUpdates = wireAdminListUpdates;

// === SECTION-MASTER FRONT UI DROPDOWN ============================
// Populates the <select id="section-incharge-select"> with the sections
// the current user is section-in-charge of. Admins/Superadmins see all sections.
// === SECTION-MASTER FRONT UI DROPDOWN ============================
// Populates <select id="section-incharge-select"> with allowed sections.
// Admin/Superadmin => all active sections; Section Master => only their sections.
// === SECTION-MASTER FRONT UI DROPDOWN (FIXED) ===
async function populateSMSectionSelect() {
  try {
    const sel = document.getElementById("section-incharge-select");
    if (!sel) { console.warn("[SM] select not found"); return; }

    sel.innerHTML = '<option value="">Select Section In-charge</option>';
    if (!window.currentTenantId) return;

    // Who am I?
    const { data: { user } } = await sb.auth.getUser();
    const userEmail = (user?.email || "").toLowerCase();
    const isAdminish = ["ADMIN", "SUPERADMIN"].includes(window.currentRole);

    let sectionRows = [];
    if (isAdminish) {
      const { data, error } = await sb
        .from("sections")
        .select("id, section_code, section_name")
        .eq("tenant_id", window.currentTenantId)
        .eq("is_active", true)
        .order("section_code");
      if (error) throw error;
      sectionRows = data || [];
    } else {
      // resolve my employee id
      const { data: emp, error: e1 } = await sb
        .from("employees")
        .select("id")
        .eq("tenant_id", window.currentTenantId)
        .ilike("email", userEmail)
        .maybeSingle();
      if (e1) throw e1;
      if (!emp?.id) { console.warn("[SM] no employee for user", userEmail); return; }

      // sections where I am in-charge
      const { data: links, error: e2 } = await sb
        .from("section_masters")
        .select("section_id")
        .eq("tenant_id", window.currentTenantId)
        .eq("employee_id", emp.id);
      if (e2) throw e2;
      const ids = (links || []).map(r => r.section_id);
      if (!ids.length) { console.warn("[SM] user has no sections"); return; }

      const { data: secs, error: e3 } = await sb
        .from("sections")
        .select("id, section_code, section_name")
        .in("id", ids)
        .eq("tenant_id", window.currentTenantId)
        .eq("is_active", true)
        .order("section_code");
      if (e3) throw e3;
      sectionRows = secs || [];
    }

    // paint options - VALUE = UUID (very important)
    sectionRows.forEach(s => {
      const o = document.createElement("option");
      o.value = s.id; // <-- UUID
      o.textContent = s.section_name
        ? `${s.section_code} - ${s.section_name}`
        : s.section_code;
      sel.appendChild(o);
    });

    // auto-select first valid & trigger load
    const first = Array.from(sel.options).find(opt => opt.value);
    if (first) {
      sel.value = first.value;
      await loadSectionFrontUI(first.value);
    }

    console.log("[SM] options:", sectionRows.length, sectionRows.map(s => s.id));
  } catch (err) {
    console.error("[populateSMSectionSelect]", err);
  }
}
window.populateSMSectionSelect = populateSMSectionSelect;



// Make callable elsewhere
window.populateSMSectionSelect = populateSMSectionSelect;

// ======== Fetch month (from dropdowns) and paint both viewers ========
async function refreshMonthlyViewer(sectionId) {
  try {
    if (!sectionId || !window.currentTenantId) return;

    // --- Read Month/Year from the dropdowns (fall back to current UTC month) ---
    const now = new Date();
    const yEl = document.getElementById("yearSelect") || document.getElementById("year-select");
    const mEl = document.getElementById("monthSelect") || document.getElementById("month-select");
    const y = parseInt(yEl?.value || now.getUTCFullYear(), 10);
    const m = parseInt(mEl?.value || (now.getUTCMonth() + 1), 10);

    const monthStart = new Date(Date.UTC(y, m - 1, 1));
    const monthEnd = new Date(Date.UTC(y, m, 1));
    const ymdStart = monthStart.toISOString().slice(0, 10);
    const ymdEnd = monthEnd.toISOString().slice(0, 10);

    // --- (Optional) Joined fetch used by the compact monthly grid ---
    const { data, error } = await sb
      .from('shift_assignments')
      .select(`
        employee_id,
        work_date,
        shifts:shift_id(shift_code),
        employees:employee_id(full_name, employee_code, section_id),
        sections:section_id(section_code)
      `)
      .eq('tenant_id', window.currentTenantId)
      .eq('section_id', sectionId)
      .gte('work_date', ymdStart)
      .lt('work_date', ymdEnd);

    if (error) {
      console.error('[monthly] fetch error', error);
      return;
    }

    const rows = (data || []).map(r => ({
      employee_id: r.employee_id,
      employee_name: r.employees?.full_name || r.employee_id,
      section_code: r.sections?.section_code || "",
      work_date: r.work_date,
      shift_code: r.shifts?.shift_code || ""
    }));

    // --- Paint the main "Saved Shifts - Monthly" table for THIS month ---
    await window.renderMonthlyAssignments?.(sectionId, monthStart);

    // --- If you are also showing the compact monthly grid, keep it too ---
    window.renderMonthlyGrid?.({ rows, monthStart: ymdStart });

  } catch (e) {
    console.error('[monthly] viewer error', e);
  }
}




// ========== WEEKLY SAVED VIEWER ==========
// window.renderAssignmentsViewer = function renderAssignmentsViewer(assignments) {
//   const host = document.getElementById("saved-weekly");
//   if (!host) return;

//   if (!assignments || !assignments.length) {
//     host.innerHTML = `<div class="muted">No assignments saved yet for this week.</div>`;
//     return;
//   }

//   // Group by date (YYYY-MM-DD) then by employee
//   const byDate = new Map();
//   for (const a of assignments) {
//     if (!a.work_date) continue;
//     if (!byDate.has(a.work_date)) byDate.set(a.work_date, []);
//     byDate.get(a.work_date).push(a);
//   }

//   const dates = Array.from(byDate.keys()).sort();
//   let html = `<table class="mini"><thead><tr><th>Date</th><th>Employee</th><th>Shift</th></tr></thead><tbody>`;

//   for (const d of dates) {
//     const rows = byDate.get(d);
//     for (const r of rows) {
//       html += `<tr>
//         <td>${d}</td>
//         <td>${r.employee_name || r.employee_id}</td>
//         <td>${r.shift_code || r.shift_name || r.shift_id || "-"}</td>
//       </tr>`;
//     }
//   }

//   html += `</tbody></table>`;
//   host.innerHTML = html;
// };

// ========== MONTHLY SAVED VIEWER ==========
// Replace your existing monthly renderer with this single definition

// Role-based navigation visibility control
// Role-based navigation visibility control
function updateNavigationForRole() {
  const role = window.currentRole || window.currentUserRole;

  // Get navigation links
  const loginLink = document.querySelector('nav a[href="login.html"]');
  const adminLink = document.querySelector('nav a[href="admin.html"]');
  const sectionLink = document.querySelector('nav a[href="section.html"]');

  console.log('[NAV] Updating navigation for role:', role || 'LOGGED_OUT');

  // Helper function to show/hide links using both methods
  const showLink = (link, show) => {
    if (!link) return;

    if (show) {
      link.classList.add('show');
      link.style.display = ''; // Clear any inline styles
      link.style.opacity = '1';
      link.style.visibility = 'visible';
    } else {
      link.classList.remove('show');
      link.style.display = 'none'; // Force hide
    }
  };

  // Apply role-based visibility rules
  switch (role) {
    case 'SECTION_MASTER':
      showLink(loginLink, true);
      showLink(adminLink, false);
      showLink(sectionLink, true);
      break;

    case 'REPORTING_MANAGER':
      showLink(loginLink, true);
      showLink(adminLink, false);
      showLink(sectionLink, true);
      break;

    case 'ADMIN':
    case 'SUPERADMIN':
      showLink(loginLink, true);
      showLink(adminLink, true);
      showLink(sectionLink, true);
      break;

    case null:
    case undefined:
    case '':
    default:
      showLink(loginLink, true);
      showLink(adminLink, false);
      showLink(sectionLink, false);
      break;
  }
}

// Make it globally available
window.updateNavigationForRole = updateNavigationForRole;

// Make it globally available
window.updateNavigationForRole = updateNavigationForRole;

/* ------------------ 4) Tenant/role hydration ------------------ */
async function hydrateTenantAndRole() {
  // Get the current user's ID from the session
  const { data: { session } } = await sb.auth.getSession();
  if (session?.user?.id) {
    window.currentUserId = session.user.id;
    console.log("[hydrate] currentUserId set to:", window.currentUserId);
  } else {
    window.currentUserId = null;
  }

  const { data: mappings, error } = await sb
    .from("user_tenants")
    .select("tenant_id, role, tenants!inner(name, status, plan)")
    .order("tenant_id", { ascending: true });

  if (error) {
    console.warn("[hydrate] user_tenants error:", error);
    window.currentUserId = null;
    window.currentTenantId = null;
    window.currentTenantPlan = null;
    setUserRole(null); // Use new function
    return;
  }

  if (mappings?.length) {
    window.currentTenantId = mappings[0].tenant_id;
    window.currentTenantPlan = mappings[0].tenants.plan || 'basic';
    setUserRole(mappings[0].role); // Use new function
    console.log("[hydrate] tenant:", mappings[0].tenants.name, "role:", mappings[0].role, "plan:", window.currentTenantPlan);
    window.currentRole = mappings[0].role;
    console.log("[hydrate] tenant:", mappings[0].tenants.name, "role:", window.currentRole);
    updateNavigationForRole();
    window.showProvisionBoxes?.();
    window.toggleAdminDashboard?.();   // show/hide the dashboard
    await window.ensureAdminWiring?.(); // wire buttons & forms

    await window.populateSectionStoreCodes?.();
    await window.populateEmployeeCodeDropdowns?.();
    await window.populateInchargeDropdowns?.();
    await window.populateShiftSectionCodes?.();
    await wireRealtimeDropdownUpdates();
    await window.bootAdminArea?.();
    await window.populateSMSectionSelect?.();
    await window.populateAdminDropdowns?.();
  } else {
    window.currentUserId = null;
    window.currentTenantId = null;
    window.currentRole = null;
    updateNavigationForRole();
  }
}

// Example: load current month
// const now = new Date();
// await renderMonthlyAssignments(now.getFullYear(), now.getMonth() + 1);


/* ------------------ 5) Accept invite via ?invite= ------------------ */
async function maybeAcceptInvite(showHintIfNoSession = false) {
  const params = new URLSearchParams(location.search);
  const invite = params.get("invite");
  if (!invite) return;

  const { data: { session } } = await sb.auth.getSession();
  if (!session?.user) {
    if (showHintIfNoSession) {
      const el = document.getElementById("accept-result");
      if (el) {
        el.style.display = "block";
        el.textContent = "You must log in (with the invited email) to accept the invite link.";
      }
    }
    return;
  }
  const { error } = await sb.rpc("accept_tenant_invite", { p_token: invite });
  const el = document.getElementById("accept-result");
  if (error) {
    if (el) { el.style.display = "block"; el.textContent = "Invite accept failed: " + error.message; }
    return;
  }
  if (el) { el.style.display = "block"; el.textContent = "Invite accepted. You-™ve been added to the restaurant."; }
  await hydrateTenantAndRole();
}

/* ------------------ 6) Role-gated -œCreate Admin / Employee- ------------------ */
// Create Admin (SUPERADMIN only)
//   document.getElementById("formCreateAdmin")?.addEventListener("submit", async (e) => {
//     e.preventDefault();
//     if (!window.currentTenantId) return alert("No tenant selected");
//     if (window.currentRole !== "SUPERADMIN") return alert("Only SUPERADMIN can create admins");

//     const email = document.getElementById("adminEmail").value.trim();
//     const full_name = document.getElementById("adminName").value.trim();

//     const { data, error } = await sb.functions.invoke("provision_user", {
//       body: { tenant_id: window.currentTenantId, email, full_name, role: "ADMIN" }
//     });

//     if (error) {
//       // try to surface JSON body
//       let details = null; try { details = await error.context?.json(); } catch {}
//       return alert("Failed: " + (details?.error || error.message));
//     }

//     document.getElementById("adminResult").textContent =
//       `Admin created.\nEmail: ${email}\nTemp password: ${data.temp_password}\nShare securely and ask them to change it on first login.`;
//   });

//   Create Employee (ADMIN & SUPERADMIN)
document.getElementById("formCreateAdmin")?.addEventListener("submit", async (e) => {
  e.preventDefault();

  try {
    // ----- Validation -----
    if (!window.currentTenantId) {
      return alert("No tenant selected. Please ensure you're logged in.");
    }
    if (window.currentRole !== "SUPERADMIN") {
      return alert("Only SUPERADMIN can create admins");
    }

    const emailEl = document.getElementById("adminEmail");
    const nameEl = document.getElementById("adminName");
    const roleEl = document.getElementById("adminRole"); // optional dropdown in your UI

    const email = (emailEl?.value || "").trim();
    const full_name = (nameEl?.value || "").trim();
    const role = (roleEl?.value || "ADMIN").trim() || "ADMIN";

    if (!email) return alert("Please enter an email address");
    if (!full_name) return alert("Please enter a full name");
    if (!email.includes("@")) return alert("Please enter a valid email address");

    console.log("[ADMIN-CREATE] Starting creation with:", {
      tenant_id: window.currentTenantId, email, full_name, role
    });

    // ----- Loading state -----
    const submitBtn = e.target.querySelector('button[type="submit"]');
    const originalText = submitBtn?.textContent || "Create Admin User";
    if (submitBtn) {
      submitBtn.textContent = "Creating...";
      submitBtn.disabled = true;
    }

    // ----- Call Edge Function (server generates password & maps user_tenants) -----
    const payload = {
      email,
      full_name,
      tenant_id: window.currentTenantId,   // must be a valid tenants.id (UUID)
      role                                   // 'ADMIN' or 'SUPERADMIN'
      // temp_password: optional — if omitted, server generates one
    };

    const { data, error } = await window.sb.functions.invoke("provision_user", { body: payload });

    // ----- Restore button state -----
    if (submitBtn) {
      submitBtn.textContent = originalText;
      submitBtn.disabled = false;
    }

    // ----- Handle errors -----
    if (error || !data?.ok) {
      console.error("[ADMIN-CREATE] Edge function error:", error || data);
      let errorMessage = error?.message || data?.error || "Unknown error";
      // Try to surface detailed error (if Functions client provided a response body)
      if (error?.context) {
        try {
          const details = await error.context.json();
          errorMessage = details?.error || details?.message || errorMessage;
        } catch { /* ignore parse errors */ }
      }
      return alert("Failed to create admin: " + errorMessage);
    }

    console.log("[ADMIN-CREATE] Success response:", data);

    // ----- Success UI -----
    const tempPasswordFromServer = data.temp_password;
    const resultEl = document.getElementById("adminResult");
    if (resultEl) {
      resultEl.style.display = "block";
      resultEl.textContent =
        `Admin created successfully!\n` +
        `Email: ${payload.email}\n` +
        `Temporary password: ${tempPasswordFromServer}\n` +
        `Please share these credentials securely and ask them to change the password on first login.`;
    }

    // Clear form
    if (emailEl) emailEl.value = "";
    if (nameEl) nameEl.value = "";
    if (roleEl) roleEl.value = "ADMIN";

    // Alert summary
    alert(
      `Admin user created successfully!\n\n` +
      `Email: ${data.email}\n` +
      `Temporary password: ${tempPasswordFromServer}\n\n` +
      `They can log in now and should change the password on first login.`
    );

  } catch (err) {
    console.error("[ADMIN-CREATE] Unexpected error:", err);

    // Restore button state
    const submitBtn = e.target.querySelector('button[type="submit"]');
    if (submitBtn) {
      submitBtn.textContent = "Create Admin User";
      submitBtn.disabled = false;
    }

    alert("Unexpected error creating admin: " + (err?.message || err));
  }
});


/* ------------------ 7) Masters fetch (Refresh button) ------------------ */
document.getElementById("btnRefresh")?.addEventListener("click", async () => {
  if (!window.currentTenantId) return alert("Please log in first.");
  await fetchMastersFromSupabase();   // this is defined in your big non-module script below
  window.showProvisionBoxes?.();
  window.toggleAdminDashboard?.();
  await window.bootAdminArea?.();
});

/* ------------------ 8) Initial boot ------------------ */
(async () => {
  const { data: { session } } = await sb.auth.getSession();
  if (session?.user) {
    await hydrateTenantAndRole();
    window.showProvisionBoxes?.();
    window.toggleAdminDashboard?.();
    await window.bootAdminArea?.();
    await window.populateAdminDropdowns?.();
    await maybeAcceptInvite();

    // CHANGED: Don't force redirect on page load (allows free navigation)
    redirectBasedOnRole(false);
  } else {
    window.currentRole = null;
    window.currentTenantId = null;
    updateNavigationForRole(); // Will show only Login link
  }
  updateAuthUI();
})();

function updateAuthUI() {
  // Minimal UI toggles - your page shows the auth box always; we just toggle invite area here.
  const inviteBox = document.getElementById("invite-box");
  if (inviteBox) {
    if (window.currentTenantId && ["ADMIN", "SUPERADMIN"].includes(window.currentRole)) {
      inviteBox.style.display = "block";
    } else {
      inviteBox.style.display = "none";
      const r = document.getElementById("invite-result");
      if (r) r.textContent = "";
    }
  }
}


function toggleAdminDashboard() {
  const isSuper = window.currentRole === "SUPERADMIN";
  const isAdmin = isSuper || window.currentRole === "ADMIN";
  const dash = document.getElementById("adminDashboard");
  if (dash) dash.style.display = isAdmin ? "block" : "none";
  const buttons = dash?.querySelectorAll('button[data-tab]');
  buttons?.forEach(btn => {
    btn.onclick = () => {
      const tabId = btn.getAttribute('data-tab');
      dash.querySelectorAll('.admin-tab').forEach(div => div.style.display = 'none');
      const target = dash.querySelector('#' + tabId);
      if (target) target.style.display = 'block';
    };
  });
}

// Add this to your app.js
window.verifySectionAccess = async function (sectionId) {
  if (!sectionId) return false;

  // Admins can access any section
  if (["ADMIN", "SUPERADMIN"].includes(window.currentRole)) {
    return true;
  }

  // Section masters can only access their assigned sections
  if (window.currentRole === "SECTION_MASTER") {
    try {
      const { data: { user } } = await window.sb.auth.getUser();
      const userEmail = (user?.email || "").toLowerCase();

      // Get my employee ID
      const { data: emp } = await window.sb
        .from("employees")
        .select("id")
        .eq("tenant_id", window.currentTenantId)
        .ilike("email", userEmail)
        .maybeSingle();

      if (!emp?.id) return false;

      // Check if I'm assigned to this section
      const { data: assignment } = await window.sb
        .from("section_masters")
        .select("id")
        .eq("tenant_id", window.currentTenantId)
        .eq("employee_id", emp.id)
        .eq("section_id", sectionId)
        .maybeSingle();

      return !!assignment;
    } catch (error) {
      console.error("Section access verification failed:", error);
      return false;
    }
  }

  return false;
};

// Robust visibility toggle for Admin Dashboard (ADMIN/SUPERADMIN)
window.toggleAdminDashboard = function toggleAdminDashboard() {
  const role = window.currentRole;
  const isSuper = role === "SUPERADMIN";
  const isAdmin = isSuper || role === "ADMIN";

  // Section masters should NOT see admin dashboard
  const dash = document.getElementById("adminDashboard");
  if (dash) {
    if (isAdmin) {
      dash.style.display = "block";
    } else {
      dash.style.display = "none";
      // Also hide the admin navigation link
      const adminNavLink = document.querySelector('nav a[href="admin.html"]');
      if (adminNavLink) adminNavLink.style.display = "none";
    }
  }

  console.log("[admin-dashboard]", { role, shown: isAdmin });
};

// Wait until role + element exist, then show once
(function watchDashboard() {
  const ready = !!window.currentRole && !!document.getElementById("adminDashboard");
  if (ready) {
    window.toggleAdminDashboard?.();
  } else {
    setTimeout(watchDashboard, 200);
  }
})();

getInchargeSelectEl()?.addEventListener('change', loadRosterForSelected);
document.getElementById('btnRefresh')?.addEventListener('click', loadRosterForSelected);
// NOTE: Save button handler is already attached at line 1280 via elSave.onclick
// Removed duplicate handler here to prevent double-save and duplicate key errors


// Keep weekStartISO in sync when the user changes weeks and reload the grid
(function wireWeekChange() {
  const wk = document.querySelector("#weekSelect, select[name='week']");
  if (!wk) return;
  const syncWeek = () => {
    const iso = deriveWeekStartISO(); // this will also write #weekStartISO if present
    // optional: log it for sanity
    console.log("[week] start =", iso);
    loadRosterForSelected();          // reload employees/assignments for the new week
  };
  wk.addEventListener("change", syncWeek);
})();





/* =================== ADMIN CRUD (Supabase) =================== */
function requireTenant() {
  if (!window.currentTenantId) { alert("No tenant selected. Log in first."); throw new Error("no tenant"); }
}
function isAdminRole() {
  return window.currentRole === "ADMIN" || window.currentRole === "SUPERADMIN";
}
async function listStores() {
  requireTenant();
  const { data, error } = await sb.from('stores')
    .select('id, store_code, store_address')
    .eq('tenant_id', window.currentTenantId)
    .eq('is_active', true)
    .order('store_code', { ascending: true });
  if (error) throw error;
  return data || [];
}
async function listSections() {
  requireTenant();
  const { data, error } = await sb.from('sections')
    .select('id, section_code, section_name, store_id')
    .eq('tenant_id', window.currentTenantId)
    .eq('is_active', true)
    .order('section_code', { ascending: true });
  if (error) throw error;
  return data || [];
}
async function listEmployees(sectionId = null) {
  requireTenant();
  let q = sb.from('employees')
    .select('id, employee_code, full_name, email, status, store_id, section_id, last_working_date')
    .eq('tenant_id', window.currentTenantId)
    .order('full_name', { ascending: true });
  if (sectionId) q = q.eq('section_id', sectionId);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}
async function listShifts(sectionId = null) {
  requireTenant();
  let q = sb.from('shifts')
    .select('id, shift_code, shift_name, from_time, to_time, store_id, section_id, category')
    .eq('tenant_id', window.currentTenantId)
    .eq('is_active', true)
    .order('shift_code', { ascending: true });
  if (sectionId) q = q.eq('section_id', sectionId);
  const { data, error } = await q;
  if (error) throw error;
  return data || [];
}
async function listSectionMasters(sectionId) {
  requireTenant();
  const { data, error } = await sb.from('section_masters')
    .select('id, section_id, employee_id')
    .eq('tenant_id', window.currentTenantId)
    .eq('section_id', sectionId);
  if (error) throw error;
  return data || [];
}
async function populateAdminDropdowns() {
  if (!isAdminRole()) return;

  // Fetch everything with IDs AND codes
  const [storesRes, sectionsRes, employeesRes] = await Promise.all([
    sb.from('stores')
      .select('id, store_code, store_address')
      .eq('tenant_id', window.currentTenantId)
      .eq('is_active', true)
      .order('store_code'),
    sb.from('sections')
      .select('id, section_code, section_name, store_id')
      .eq('tenant_id', window.currentTenantId)
      .eq('is_active', true)
      .order('section_code'),
    sb.from('employees')
      .select('id, full_name, employee_code, store_id, section_id')
      .eq('tenant_id', window.currentTenantId)
      .order('full_name'),
  ]);

  const stores = storesRes.error ? [] : (storesRes.data || []);
  const sections = sectionsRes.error ? [] : (sectionsRes.data || []);
  const employees = employeesRes.error ? [] : (employeesRes.data || []);

  if (storesRes.error) console.error('[populateAdminDropdowns] stores error', storesRes.error);
  if (sectionsRes.error) console.error('[populateAdminDropdowns] sections error', sectionsRes.error);
  if (employeesRes.error) console.error('[populateAdminDropdowns] employees error', employeesRes.error);

  // Helper to paint a select with UUID values and code labels - WITH SPECIFIC PLACEHOLDERS
  const paint = (id, rows, getValue, getLabel, placeholder = '- select -') => {
    const sel = document.getElementById(id);
    if (!sel) return;
    sel.innerHTML = '';
    const ph = document.createElement('option');
    ph.value = '';
    ph.textContent = placeholder; // Use specific placeholder
    sel.appendChild(ph);
    rows.forEach(r => {
      const o = document.createElement('option');
      o.value = getValue(r);        // UUID
      o.textContent = getLabel(r);  // Human-readable label
      sel.appendChild(o);
    });
    console.log('[populateAdminDropdowns] painted', id, '->', sel.options.length, 'options');
  };

  // Sections tab (store select for creating sections) - VALUE = UUID, LABEL = code
  paint('section_store_id', stores,
    s => s.id,  // VALUE: UUID
    s => `${s.store_code}${s.store_address ? ' - ' + s.store_address : ''}`,  // LABEL: code + address
    '- Select store for section -'  // SPECIFIC PLACEHOLDER
  );

  // Employees tab - VALUES = UUIDs, LABELS = codes/names
  paint('emp_store_id_admin', stores,
    s => s.id,  // VALUE: UUID
    s => s.store_code,  // LABEL: just the code
    '- Select employee\'s store -'  // SPECIFIC PLACEHOLDER
  );
  paint('emp_section_id_admin', sections,
    s => s.id,  // VALUE: UUID  
    s => `${s.section_code}${s.section_name ? ' - ' + s.section_name : ''}`,  // LABEL: code + name
    '- Select employee\'s section -'  // SPECIFIC PLACEHOLDER
  );

  // Section Masters tab
  paint('sm_section_id', sections,
    s => s.id,  // VALUE: UUID
    s => `${s.section_code}${s.section_name ? ' - ' + s.section_name : ''}`,  // LABEL: code + name
    '- Select section to assign -'  // SPECIFIC PLACEHOLDER
  );
  paint('sm_employee_id', employees,
    e => e.id,  // VALUE: UUID
    e => `${e.full_name} (${e.employee_code || '-'})`,  // LABEL: name + code
    '- Select employee as in-charge -'  // SPECIFIC PLACEHOLDER
  );

  // Reporting manager provisioning
  paint('rm_employee_id', employees,
    e => e.id,
    e => `${e.full_name} (${e.employee_code || '-'})`,
    '- Select employee to promote -'
  );
  paint('rm_store_id', stores,
    s => s.id,
    s => `${s.store_code}${s.store_address ? ' - ' + s.store_address : ''}`,
    '- Select store -'
  );
  const rmSections = document.getElementById('rm_section_ids');
  if (rmSections) {
    rmSections.innerHTML = '';
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Select sections';
    placeholder.disabled = true;
    placeholder.hidden = true;
    rmSections.appendChild(placeholder);
    sections.forEach((s) => {
      const option = document.createElement('option');
      option.value = s.id;
      option.textContent = `${s.section_code}${s.section_name ? ' - ' + s.section_name : ''}`;
      rmSections.appendChild(option);
    });
  }

  // Shifts tab
  paint('shift_store_id', stores,
    s => s.id,  // VALUE: UUID
    s => s.store_code,  // LABEL: code
    '- Select store for shift -'  // SPECIFIC PLACEHOLDER
  );
  paint('shift_section_id', sections,
    s => s.id,  // VALUE: UUID
    s => `${s.section_code}${s.section_name ? ' - ' + s.section_name : ''}`,  // LABEL: code + name
    '- Select section for shift -'  // SPECIFIC PLACEHOLDER
  );
}

window.populateAdminDropdowns = populateAdminDropdowns;


function wireAdminForms() {
  if (!isAdminRole()) return;
  const dash = document.getElementById('adminDashboard');
  if (dash) {
    dash.querySelectorAll('.admin-tab').forEach((div, i) => div.style.display = i === 0 ? 'block' : 'none');
  }
  document.getElementById('formCreateStore')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = document.getElementById('store_code').value.trim();
    if (!code) return alert('Please enter Store code');
    const addr = document.getElementById('store_address').value.trim() || null;

    const { error } = await sb.rpc('upsert_store_by_code', {
      p_tenant: window.currentTenantId,
      p_code: code,
      p_addr: addr
    });
    if (error) return alert(`Create store failed: ${error.message}`);

    await refreshAllAfterStoreCreate(code);
    console.log('[STORE] ✓ Store saved:', code);
  });


  document.getElementById('btnListStores')?.addEventListener('click', async () => {
    const stores = await listStores();
    document.getElementById('storeList').textContent = JSON.stringify(stores, null, 2);
  });

  async function populateSectionStoreCodes() {
    const { data, error } = await sb.from('stores')
      .select('store_code')
      .eq('tenant_id', window.currentTenantId)
      .eq('is_active', true)
      .order('store_code');
    if (error) { console.error(error); return; }
    const sel = document.getElementById('section_store_code');
    sel.innerHTML = (data || []).map(s => `<option value="${s.store_code}">${s.store_code}</option>`).join('');
  }
  document.getElementById('formCreateSection')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const secCode = document.getElementById('section_code').value.trim();
    const secName = document.getElementById('section_name').value.trim() || null;
    const storeCode = document.getElementById('section_store_code').value;
    if (!secCode || !storeCode) return alert('Please enter Section code and select Store code');

    const { error } = await sb.rpc('upsert_section_by_code', {
      p_tenant: window.currentTenantId,
      p_sec_code: secCode,
      p_sec_name: secName,
      p_store_code: storeCode
    });
    if (error) return alert(`Create section failed: ${error.message}`);

    await refreshAllAfterSectionCreate(secCode);
    console.log('[SECTION] ✓ Section saved:', secCode);
  });

  document.getElementById('btnListSections')?.addEventListener('click', async () => {
    const sections = await listSections();
    document.getElementById('sectionList').textContent = JSON.stringify(sections, null, 2);
  });

  //   async function populateEmployeeCodeDropdowns() {
  //   const [stores, sections] = await Promise.all([
  //     sb.from('stores').select('store_code').eq('tenant_id', window.currentTenantId).eq('is_active', true).order('store_code'),
  //     sb.from('sections').select('section_code').eq('tenant_id', window.currentTenantId).eq('is_active', true).order('section_code'),
  //   ]);
  //   document.getElementById('emp_store_id_admin').innerHTML =
  //     (stores.data||[]).map(s=>`<option value="${s.store_code}">${s.store_code}</option>`).join('');
  //   document.getElementById('emp_section_id_admin').innerHTML =
  //     (sections.data||[]).map(s=>`<option value="${s.section_code}">${s.section_code}</option>`).join('');
  // }

  document.getElementById('btnListEmployees')?.addEventListener('click', async () => {
    const employees = await listEmployees();
    document.getElementById('employeeList').textContent = JSON.stringify(employees, null, 2);
  });
  async function populateInchargeDropdowns() {
    const [stores, sections, employees] = await Promise.all([
      sb.from('stores').select('store_code').eq('tenant_id', window.currentTenantId).eq('is_active', true).order('store_code'),
      sb.from('sections').select('section_code').eq('tenant_id', window.currentTenantId).eq('is_active', true).order('section_code'),
      sb.from('employees').select('employee_code, full_name').eq('tenant_id', window.currentTenantId).order('full_name'),
    ]);
    document.getElementById('sm_store_code').innerHTML = (stores.data || []).map(s => `<option value="${s.store_code}">${s.store_code}</option>`).join('');
    document.getElementById('sm_section_code').innerHTML = (sections.data || []).map(s => `<option value="${s.section_code}">${s.section_code}</option>`).join('');
    document.getElementById('sm_employee_code').innerHTML = (employees.data || []).map(e => `<option value="${e.employee_code}">${e.full_name} (${e.employee_code})</option>`).join('');
  }


  document.getElementById('btnListSectionMasters')?.addEventListener('click', async () => {
    const section_id = document.getElementById('sm_section_id').value;
    if (!section_id) return alert('Pick a section first');
    const sms = await listSectionMasters(section_id);
    document.getElementById('sectionMasterList').textContent = JSON.stringify(sms, null, 2);
  });

  async function populateShiftSectionCodes() {
    const { data, error } = await sb.from('sections')
      .select('section_code')
      .eq('tenant_id', window.currentTenantId)
      .eq('is_active', true)
      .order('section_code');
    if (error) { console.error(error); return; }
    document.getElementById('shift_section_code').innerHTML =
      (data || []).map(s => `<option value="${s.section_code}">${s.section_code}</option>`).join('');
  }
  document.getElementById('btnListShifts')?.addEventListener('click', async () => {
    const shifts = await listShifts();
    document.getElementById('shiftList').textContent = JSON.stringify(shifts, null, 2);
  });
}
async function bootAdminArea() {
  if (!isAdminRole()) return;
  await populateAdminDropdowns();
  wireAdminForms();
}

// ====== Bulletproof Admin Dashboard wiring (tabs + forms) ======
window.ensureAdminWiring = async function ensureAdminWiring() {
  const role = window.currentRole;
  const isAdmin = role === "ADMIN" || role === "SUPERADMIN";
  const dash = document.getElementById("adminDashboard");
  if (!dash || !isAdmin) {
    console.log("[admin-wiring] dashboard missing or user not admin; skip");
    return;
  }

  if (dash.__wired) {
    // Already wired once-still refresh dropdowns when we can
    console.log("[admin-wiring] already wired; refreshing dropdowns");
    try { await window.populateAdminDropdowns?.(); } catch (e) { console.warn(e); }
    return;
  }

  console.log("[admin-wiring] wiring now-¦");
  dash.__wired = true;

  // --- TAB SWITCHING (event delegation)
  dash.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-tab]");
    if (!btn) return;
    const tabId = btn.getAttribute("data-tab");
    dash.querySelectorAll(".admin-tab").forEach(div => div.style.display = "none");
    const target = dash.querySelector("#" + tabId);
    if (target) target.style.display = "block";
  });

  // --- STORES
  dash.querySelector("#formCreateStore")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      if (!window.currentTenantId) return alert("No tenant. Please sign in again.");
      const store_code = dash.querySelector("#store_code")?.value?.trim();
      const store_name = dash.querySelector("#store_name")?.value?.trim() || null;
      const store_address = dash.querySelector("#store_address")?.value?.trim() || null;
      const { data: newStore, error } = await sb.from("stores").insert({
        tenant_id: window.currentTenantId, store_code, store_name, store_address, is_active: true,
        created_by: window.currentUserId
      }).select().single();
      if (error) throw error;

      // Log audit change for store creation
      await logAuditChange('stores', newStore.id, 'CREATE', null, newStore, 'Store created');

      console.log("[STORE] ✓ Store created:", store_code);
      dash.querySelector("#btnListStores")?.click();
      await window.populateAdminDropdowns?.();
      await refreshAllAfterStoreCreate(store_code);

    } catch (err) {
      console.error(err);
      alert("Create store failed: " + (err.message || err));
    }
  });

  dash.querySelector("#btnListStores")?.addEventListener("click", async () => {
    try {
      const { data, error } = await sb.from("stores")
        .select("id, store_code, store_address")
        .eq("tenant_id", window.currentTenantId)
        .eq("is_active", true)
        .order("store_code", { ascending: true });
      if (error) throw error;
      dash.querySelector("#storeList").textContent = JSON.stringify(data || [], null, 2);
    } catch (err) {
      console.error("[STORE] List stores failed:", err);
    }
  });

  // --- SECTIONS
  dash.querySelector("#formCreateSection")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const section_code = dash.querySelector("#section_code")?.value?.trim();
      const section_name = dash.querySelector("#section_name")?.value?.trim() || null;
      const store_id = dash.querySelector("#section_store_id")?.value;
      const { data: newSection, error } = await sb.from("sections").insert({
        tenant_id: window.currentTenantId, section_code, section_name, store_id, is_active: true,
        created_by: window.currentUserId
      }).select().single();
      if (error) throw error;

      // Log audit change for section creation
      await logAuditChange('sections', newSection.id, 'CREATE', null, newSection, 'Section created');

      console.log("[SECTION] ✓ Section created:", section_code);
      dash.querySelector("#btnListSections")?.click();
      await window.populateAdminDropdowns?.();
      await refreshAllAfterSectionCreate(section_code);
    } catch (err) {
      console.error(err);
      alert("Create section failed: " + (err.message || err));
    }
  });

  dash.querySelector("#btnListSections")?.addEventListener("click", async () => {
    try {
      const { data, error } = await sb.from("sections")
        .select("id, section_code, section_name, store_id")
        .eq("tenant_id", window.currentTenantId)
        .eq("is_active", true)
        .order("section_code", { ascending: true });
      if (error) throw error;
      dash.querySelector("#sectionList").textContent = JSON.stringify(data || [], null, 2);
    } catch (err) {
      console.error("[SECTION] List sections failed:", err);
    }
  });

  // --- EMPLOYEES
  dash.querySelector("#formCreateEmployeeAdmin")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const employee_code = dash.querySelector("#emp_code_admin")?.value?.trim() || null;
      const full_name = dash.querySelector("#emp_full_name_admin")?.value?.trim();
      const email = dash.querySelector("#emp_email_admin")?.value?.trim() || null;
      const store_id = dash.querySelector("#emp_store_id_admin")?.value;
      const section_id = dash.querySelector("#emp_section_id_admin")?.value;
      // --- ensure we have UUIDs even if a dropdown accidentally has codes ---
      const looksLikeUuid = (v) =>
        typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

      let resolvedStoreId = store_id;
      let resolvedSectionId = section_id;

      if (resolvedStoreId && !looksLikeUuid(resolvedStoreId)) {
        const { data: s, error: sErr } = await sb
          .from("stores")
          .select("id")
          .eq("tenant_id", window.currentTenantId)
          .eq("store_code", resolvedStoreId)
          .maybeSingle();
        if (sErr || !s) throw new Error(`Invalid store selection. Expected UUID but got: "${store_id}". Please refresh and try again.`);
        resolvedStoreId = s.id;
      }

      if (resolvedSectionId && !looksLikeUuid(resolvedSectionId)) {
        const { data: sec, error: secErr } = await sb
          .from("sections")
          .select("id")
          .eq("tenant_id", window.currentTenantId)
          .eq("section_code", resolvedSectionId)
          .maybeSingle();
        if (secErr || !sec) throw new Error(`Invalid section selection. Expected UUID but got: "${section_id}". Please refresh and try again.`);
        resolvedSectionId = sec.id;
      }

      // Create the employee record
      const { data: newEmployee, error } = await sb.from("employees").insert({
        tenant_id: window.currentTenantId,
        employee_code,
        full_name,
        email,
        store_id: resolvedStoreId,
        section_id: resolvedSectionId,
        status: 'ACTIVE',
        created_by: window.currentUserId
      }).select().single();
      if (error) throw error;

      // Log audit change for employee creation
      await logAuditChange('employees', newEmployee.id, 'CREATE', null, newEmployee, 'Employee created');

      console.log("[EMPLOYEE] ✓ Employee created:", full_name);
      dash.querySelector("#btnListEmployees")?.click();
      await window.populateAdminDropdowns?.();

    } catch (err) {
      console.error(err);
      alert("Create employee failed: " + (err.message || err));
    }
  });

  dash.querySelector("#btnListEmployees")?.addEventListener("click", async () => {
    try {
      const { data, error } = await sb.from("employees")
        .select("id, employee_code, full_name, email, status, store_id, section_id, last_working_date")
        .eq("tenant_id", window.currentTenantId)
        .order("full_name", { ascending: true });
      if (error) throw error;
      dash.querySelector("#employeeList").textContent = JSON.stringify(data || [], null, 2);
    } catch (err) {
      console.error("[EMPLOYEE] List employees failed:", err);
    }
  });

  // --- SECTION MASTERS
  // dash.querySelector("#formCreateSectionMaster")?.addEventListener("submit", async (e)=>{
  //   e.preventDefault();
  //   try {
  //     const section_id  = dash.querySelector("#sm_section_id")?.value;
  //     const employee_id = dash.querySelector("#sm_employee_id")?.value;

  //     if (!section_id)  return alert("Please select a Section");
  //     if (!employee_id) return alert("Please select an Employee");

  //     const { error } = await sb.from("section_masters").insert({
  //       tenant_id: window.currentTenantId, section_id, employee_id
  //     });
  //     if (error) throw error;
  //     alert('Section master added');
  //     dash.querySelector("#btnListSectionMasters")?.click();
  //   } catch (err) {
  //     console.error(err);
  //     alert("Add section master failed: " + (err.message || err));
  //   }
  // });

  dash.querySelector("#btnListSectionMasters")?.addEventListener("click", async () => {
    try {
      const section_id = dash.querySelector("#sm_section_id")?.value;
      if (!section_id) return alert("Pick a section first");
      const { data, error } = await sb.from("section_masters")
        .select("id, section_id, employee_id")
        .eq("tenant_id", window.currentTenantId)
        .eq("section_id", section_id);
      if (error) throw error;
      dash.querySelector("#sectionMasterList").textContent = JSON.stringify(data || [], null, 2);
    } catch (err) {
      console.error("[SECTION_MASTER] List section masters failed:", err);
    }
  });

  const rmScopeSelect = dash.querySelector('#rm_scope');
  const rmScopeFields = dash.querySelectorAll('[data-scope-field]');
  const updateRmScopeFields = () => {
    const scope = rmScopeSelect?.value || '';
    rmScopeFields.forEach((field) => {
      const targetScope = field.getAttribute('data-scope-field');
      if (!targetScope) return;
      field.style.display = scope === targetScope ? '' : 'none';
    });
  };
  if (rmScopeSelect) {
    rmScopeSelect.addEventListener('change', updateRmScopeFields);
    updateRmScopeFields();
  }

  dash.querySelector('#formProvisionReportingManager')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    const resultBox = dash.querySelector('#rmProvisionResult');
    if (resultBox) {
      resultBox.style.display = 'none';
      resultBox.classList.remove('ok', 'err');
      resultBox.textContent = '';
    }

    try {
      const employeeId = dash.querySelector('#rm_employee_id')?.value || '';
      const scope = rmScopeSelect?.value || '';
      const storeIdRaw = dash.querySelector('#rm_store_id')?.value || '';
      const sectionSelect = dash.querySelector('#rm_section_ids');
      const sectionIds = Array.from(sectionSelect?.selectedOptions || [])
        .map((opt) => opt.value)
        .filter(Boolean);

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.dataset.originalText = submitBtn.textContent || '';
        submitBtn.textContent = 'Provisioning...';
      }

      if (!employeeId) throw new Error('Please select an employee.');
      if (!scope) throw new Error('Please select a scope.');

      const payload = {
        employee_id: employeeId,
        scope,
        section_ids: scope === 'SECTION' ? sectionIds : [],
        store_id: scope === 'STORE' ? (storeIdRaw || null) : null,
        send_credentials_email: true
      };

      if (scope === 'SECTION' && payload.section_ids.length === 0) {
        throw new Error('Select at least one section for this manager.');
      }
      if (scope === 'STORE' && !payload.store_id) {
        throw new Error('Select a store for this manager.');
      }

      const { data, error } = await sb.functions.invoke('provision_reporting_manager', { body: payload });
      if (error) throw new Error(error.message || 'Provision failed.');
      if (!data?.success) {
        throw new Error(data?.details || data?.error || 'Provision failed.');
      }

      let message = 'Reporting manager provisioned successfully.';
      if (data.scope === 'TENANT') {
        message += ' Scope: entire tenant.';
      } else if (data.scope === 'STORE') {
        message += ' Scope: selected store.';
      } else if (data.scope === 'SECTION') {
        message += ` Scope: ${payload.section_ids.length} section(s).`;
      }
      if (data.temp_password) {
        message += ` Temporary password: ${data.temp_password}`;
      }

      if (resultBox) {
        resultBox.classList.add('ok');
        resultBox.textContent = message;
        resultBox.style.display = 'block';
      }

      form.reset();
      updateRmScopeFields();
    } catch (err) {
      console.error('[RM] provision failed', err);
      const display = err?.message || err || 'Provision failed.';
      if (resultBox) {
        resultBox.classList.add('err');
        resultBox.textContent = display;
        resultBox.style.display = 'block';
      } else {
        alert(display);
      }
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = submitBtn.dataset.originalText || 'Provision Manager';
        delete submitBtn.dataset.originalText;
      }
    }
  });

  // --- SHIFTS
  dash.querySelector("#formCreateShift")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const shift_code = dash.querySelector("#shift_code")?.value?.trim();
      const shift_name = dash.querySelector("#shift_name")?.value?.trim();
      const from_time = dash.querySelector("#shift_from")?.value;
      const to_time = dash.querySelector("#shift_to")?.value;
      const store_id = dash.querySelector("#shift_store_id")?.value;
      const section_id = dash.querySelector("#shift_section_id")?.value;
      const category = dash.querySelector("#shift_category")?.value?.trim() || null;
      if (!store_id) return alert("Please select a Store");
      if (!section_id) return alert("Please select a Section");
      if (!shift_code) return alert("Enter a Shift Code");
      if (!shift_name) return alert("Enter a Shift Name");
      if (!from_time || !to_time || from_time >= to_time)
        return alert("Pick valid From/To times (From must be earlier than To).");

      const { data: newShift, error } = await sb.from("shifts").insert({
        tenant_id: window.currentTenantId, shift_code, shift_name,
        from_time, to_time, store_id, section_id, category, is_active: true,
        created_by: window.currentUserId
      }).select().single();
      if (error) throw error;

      // Log audit change for shift creation
      await logAuditChange('shifts', newShift.id, 'CREATE', null, newShift, 'Shift created');

      console.log("[SHIFT] ✓ Shift created:", shift_code);
      dash.querySelector("#btnListShifts")?.click();
    } catch (err) {
      console.error(err);
      alert("Create shift failed: " + (err.message || err));
    }
  });

  dash.querySelector("#btnListShifts")?.addEventListener("click", async () => {
    try {
      const { data, error } = await sb.from("shifts")
        .select("id, shift_code, shift_name, from_time, to_time, store_id, section_id, category")
        .eq("tenant_id", window.currentTenantId)
        .eq("is_active", true)
        .order("shift_code", { ascending: true });
      if (error) throw error;
      dash.querySelector("#shiftList").textContent = JSON.stringify(data || [], null, 2);
    } catch (err) {
      console.error("[SHIFT] List shifts failed:", err);
    }
  });

  // First-time dropdown populate
  try { await window.populateAdminDropdowns?.(); } catch (e) { console.warn(e); }
  // Default: show the first tab
  dash.querySelectorAll(".admin-tab").forEach((div, i) => div.style.display = i === 0 ? "block" : "none");
  console.log("[admin-wiring] done");
};

// ---------- SECTION MASTER UI (front UI) ----------

// Utility: safe text
const _t = (v) => v == null ? "" : String(v);

// 1) Populate the "Section In-charge" dropdown for the current user.
//    ADMIN/SUPERADMIN => show all sections with in-charge (if any)
//    SECTION_MASTER   => show only sections where the logged-in user's email matches the in-charge employee's email
async function populateSectionInchargeSelect() {
  const sel = document.getElementById("section-incharge-select");
  if (!sel || !window.currentTenantId) return;

  // Who am I?
  const { data: { user } } = await sb.auth.getUser();
  const myEmail = user?.email?.toLowerCase() || "";

  // Get the in-charge mapping joined to sections & employees (to read names/emails)
  // Note: left join employees so we can still show sections even if no in-charge yet
  const { data, error } = await sb
    .from("section_masters")
    .select(`
      id,
      section_id,
      employee_id,
      sections!inner(id, section_code, section_name),
      employees(id, full_name, email)
    `)
    .eq("tenant_id", window.currentTenantId);

  // Also load sections that might not have an in-charge yet so ADMINs can still pick them
  const { data: allSections, error: e2 } = await sb
    .from("sections")
    .select("id, section_code, section_name")
    .eq("tenant_id", window.currentTenantId)
    .eq("is_active", true)
    .order("section_code");

  if (error) { console.warn("[populateSectionInchargeSelect] map error", error); }
  if (e2) { console.warn("[populateSectionInchargeSelect] sections error", e2); }

  const bySectionId = new Map();
  (data || []).forEach(m => bySectionId.set(m.section_id, m));

  // ADMIN / SUPERADMIN see all sections; SECTION_MASTER filtered to their sections
  const role = window.currentRole;
  const showAll = role === "ADMIN" || role === "SUPERADMIN" || role === "REPORTING_MANAGER";

  const rows = (allSections || []).filter(sec => {
    if (showAll) return true;
    const m = bySectionId.get(sec.id);
    const empEmail = (m?.employees?.email || "").toLowerCase();
    // If section has in-charge and it's me, show it
    return empEmail && myEmail && empEmail === myEmail;
  });

  sel.innerHTML = "";
  const ph = document.createElement("option");
  ph.value = ""; ph.textContent = "Select Section In-charge";
  sel.appendChild(ph);

  rows.forEach(sec => {
    const m = bySectionId.get(sec.id);
    const label = [
      sec.section_code,
      sec.section_name ? `- ${sec.section_name}` : "",
      m?.employees?.full_name ? ` (In-charge: ${m.employees.full_name})` : ""
    ].join("");
    const opt = document.createElement("option");
    opt.value = sec.id;     // keep UUID in the value
    opt.textContent = label;
    sel.appendChild(opt);
  });

  // store a small cache we can reuse when rendering
  window.__frontCache = window.__frontCache || {};
  window.__frontCache.sectionMap = new Map((allSections || []).map(s => [s.id, s]));
  window.__frontCache.inchargeBySectionId = bySectionId;
  console.log("[front-ui] section-incharge options:", sel.options.length);
}

// 2) Load employees and shifts for a selected section and render the grid
// === LOAD employees/shifts for the selected section UUID (FIXED) ===
async function loadSectionFrontUI(sectionId) {
  try {
    const sel = document.getElementById("section-incharge-select");
    const chosen = sectionId || sel?.value || "";
    if (!chosen) { console.warn("[front-ui] no section selected"); return; }

    console.log("[front-ui] loading section:", chosen);

    // Show section and store info
    const { data: sec, error: eSec } = await sb
      .from("sections")
      .select("id, section_code, section_name, store_id, stores(store_code, store_name)")
      .eq("tenant_id", window.currentTenantId)
      .eq("id", chosen)
      .maybeSingle();
    if (eSec) console.warn(eSec);

    // Update section info
    const sectionInfo = document.getElementById("section-info");
    if (sectionInfo) {
      sectionInfo.value = sec ? `${sec.section_code} - ${sec.section_name || ""}` : "";
    }

    // Update store info
    const storeInfo = document.getElementById("store-info");
    if (storeInfo && sec?.stores) {
      storeInfo.value = sec.stores.store_name
        ? `${sec.stores.store_code} - ${sec.stores.store_name}`
        : sec.stores.store_code || "";
    } else if (storeInfo) {
      storeInfo.value = "";
    }

    // employees in this section (by UUID)
    const { data: emps, error: eEmp } = await sb
      .from("employees")
      .select("id, employee_code, full_name, email, status, section_id, store_id")
      .eq("tenant_id", window.currentTenantId)
      .eq("section_id", chosen)
      .order("full_name");
    if (eEmp) throw eEmp;

    // shifts in this section
    const { data: shf, error: eSh } = await sb
      .from("shifts")
      .select("id, shift_code, shift_name, from_time, to_time, section_id")
      .eq("tenant_id", window.currentTenantId)
      .eq("section_id", chosen)
      .eq("is_active", true)
      .order("from_time");
    if (eSh) throw eSh;

    console.log("[front-ui] employees:", emps?.length || 0, emps);
    console.log("[front-ui] shifts:", shf?.length || 0, shf);

    renderSimpleShiftGrid(emps || [], shf || []);

    window.__latestSectionEmployees = emps || [];
    window.__latestSectionInfo = sec || null;
    try {
      window.dispatchEvent(new CustomEvent('sectionEmployeesLoaded', {
        detail: {
          sectionId: chosen,
          employees: emps || [],
          section: sec || null
        }
      }));
    } catch (eventError) {
      console.warn('[front-ui] sectionEmployeesLoaded event failed', eventError);
    }
  } catch (err) {
    console.error("[loadSectionFrontUI]", err);
  }
}
window.loadSectionFrontUI = loadSectionFrontUI;


// 3) Minimal grid renderer so the UI isn-™t blank.
//    (You can improve styling later; this just shows employees with a per-day shift selector.)
// 3) Minimal grid renderer so the UI isn-™t blank.
//    Accepts either employee shape:
//    - {id, code, name}  (from RosterAPI.readSectionRoster)
//    - {id, employee_code, full_name} (from direct Supabase queries)
//    Prefills from `assignments` for the current week and
//    also paints a read-only "Saved Assignments" section.
// 3) Minimal grid renderer so the UI isn-™t blank.
//    Now accepts `assignments` and pre-selects saved shifts for each day.
// 3) Minimal grid renderer so the UI isn-™t blank.
//    Works with either the normalized RosterAPI shape OR raw table rows.
function renderSimpleShiftGrid(employees, shifts, assignments = []) {
  const host = document.getElementById("shift-grid-container");
  if (!host) return;

  // PRESERVE CURRENT SELECTIONS BEFORE RE-RENDERING
  // This prevents losing unsaved changes when the grid refreshes
  const currentSelections = new Map(); // key = `${empId}__${dayIdx}` -> shift_id
  const existingSelects = host.querySelectorAll("select.day-shift");
  existingSelects.forEach(sel => {
    const empId = sel.getAttribute("data-emp") || sel.dataset.emp;
    const dayIdx = sel.getAttribute("data-day") || sel.dataset.day;
    const shiftId = sel.value;
    if (empId && dayIdx && shiftId) {
      const key = `${empId}__${dayIdx}`;
      currentSelections.set(key, shiftId);
      console.log(`[PRESERVE] Saved selection: emp=${empId}, day=${dayIdx}, shift=${shiftId}`);
    }
  });

  host.innerHTML = "";
  if (!employees?.length) {
    host.innerHTML = `<div class="muted">No employees found in this section.</div>`;
    return;
  }
  if (!shifts?.length) {
    host.innerHTML = `<div class="muted">No shifts configured for this section.</div>`;
    return;
  }

  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  // Build a quick lookup: selected shift_id per (emp, dayIndex)
  // Priority: 1) Current UI selections (unsaved), 2) Database assignments
  const selected = new Map(); // key = `${empId}__${dayIndex}` -> shift_id

  // First, load from database assignments
  assignments.forEach(a => {
    // work_date -> day index relative to the week start
    selected.set(`${a.employee_id}__${a.dayIndex}`, a.shift_id || "");
  });

  // Then, override with current UI selections (preserves unsaved changes)
  currentSelections.forEach((shiftId, key) => {
    selected.set(key, shiftId);
    console.log(`[PRESERVE] Restoring selection: ${key} = ${shiftId}`);
  });

  const table = document.createElement("table");
  table.className = "simple-grid";

  const thead = document.createElement("thead");
  const trh = document.createElement("tr");
  trh.appendChild(document.createElement("th")).textContent = "Employee";
  days.forEach(d => trh.appendChild(document.createElement("th")).textContent = d);
  thead.appendChild(trh);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");

  // REPLACE your mkShiftSelect with this one
  const mkShiftSelect = (empId, dayIdx) => {
    const sel = document.createElement("select");
    // These three lines are what the collector relies on:
    sel.className = "day-shift";
    sel.setAttribute("data-emp", String(empId));
    sel.setAttribute("data-day", String(dayIdx));

    // placeholder
    const ph = document.createElement("option");
    ph.value = "";
    ph.textContent = "-";
    sel.appendChild(ph);

    // shift options (robust label: prefer shift_code, fallback to code/name)
    shifts.forEach(s => {
      const o = document.createElement("option");
      o.value = s.id; // IMPORTANT: value must be the shift UUID
      const labelCode = s.shift_code || s.code || s.shift_name || "shift";
      const from = s.from_time ? String(s.from_time) : "";
      const to = s.to_time ? String(s.to_time) : "";
      o.textContent = `${labelCode}${from && to ? ` (${from}-${to})` : ""}`;
      sel.appendChild(o);
    });

    return sel;
  };


  employees.forEach(emp => {
    const tr = document.createElement("tr");
    tr.appendChild(document.createElement("td")).textContent =
      `${(emp.full_name || emp.name || "").trim()}${emp.employee_code ? " (" + emp.employee_code + ")" : ""}`;

    for (let i = 0; i < 7; i++) {
      const td = document.createElement("td");
      const sel = mkShiftSelect(emp.id, i);

      // Pre-select the saved shift value for this employee+day
      const key = `${emp.id}__${i}`;
      const savedShiftId = selected.get(key);
      if (savedShiftId) {
        sel.value = savedShiftId;
      }

      td.appendChild(sel);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  host.innerHTML = "";
  host.appendChild(table);
}




function paintSavedAssignments(assignments, employees, shifts, weekStartISO) {
  const box = document.getElementById("saved-assignments");
  if (!box) return;

  // Nothing saved this week?
  if (!assignments || !assignments.length) {
    box.innerHTML = `<div class="muted">No assignments saved yet for this week.</div>`;
    return;
  }

  // Build quick lookups
  const empName = Object.fromEntries((employees || []).map(e => [e.id, (e.name + (e.code ? ` (${e.code})` : ""))]));
  const shiftCode = Object.fromEntries((shifts || []).map(s => [s.id, s.shift_code || ""]));

  // Show a tiny table with one row per assignment
  let html = `<table class="saved-week"><thead><tr>
    <th>Employee</th><th>Date</th><th>Shift</th></tr></thead><tbody>`;
  assignments
    .slice()
    .sort((a, b) => (a.work_date < b.work_date ? -1 : a.work_date > b.work_date ? 1 : 0))
    .forEach(a => {
      html += `<tr><td>${empName[a.employee_id] || a.employee_id}</td>
                   <td>${a.work_date}</td>
                   <td>${shiftCode[a.shift_id] || a.shift_id}</td></tr>`;
    });
  html += `</tbody></table>`;

  box.innerHTML = html;
}




// ===================== DATA TAB (Explorer) =====================
function _csvEscape(v) {
  if (v == null) return "";
  const s = String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function downloadCSV(filename, rows, headers) {
  const head = headers.map(_csvEscape).join(",") + "\n";
  const body = rows.map(r => headers.map(h => _csvEscape(r[h])).join(",")).join("\n");
  const blob = new Blob([head + body], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function showAuthSpinner(message = "Processing...") {
  const spinner = document.getElementById("auth-spinner");
  const messageEl = spinner?.querySelector("span");

  if (spinner) {
    if (messageEl) {
      messageEl.textContent = message;
    }
    spinner.classList.remove("hidden");
    spinner.style.display = "flex";
  }

  // Also disable the form to prevent double submission
  const loginForm = document.getElementById("login-form");
  const logoutBtn = document.getElementById("btn-logout");

  if (loginForm) {
    const inputs = loginForm.querySelectorAll("input, button");
    inputs.forEach(input => input.disabled = true);
  }

  if (logoutBtn) {
    logoutBtn.disabled = true;
  }
}

function hideAuthSpinner() {
  const spinner = document.getElementById("auth-spinner");
  if (spinner) {
    spinner.classList.add("hidden");
    spinner.style.display = "none";
  }

  // Re-enable the form
  const loginForm = document.getElementById("login-form");
  const logoutBtn = document.getElementById("btn-logout");

  if (loginForm) {
    const inputs = loginForm.querySelectorAll("input, button");
    inputs.forEach(input => input.disabled = false);
  }

  if (logoutBtn) {
    logoutBtn.disabled = false;
  }
}

function renderTable(el, columns, rows) {
  el.innerHTML = "";
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const tbody = document.createElement("tbody");
  const trh = document.createElement("tr");

  // sorting state
  let sortKey = null, sortDir = 1;

  columns.forEach(col => {
    const th = document.createElement("th");
    th.textContent = col.label;
    th.title = "Sort by " + col.label;
    th.addEventListener("click", () => {
      if (sortKey === col.key) sortDir = -sortDir;
      else { sortKey = col.key; sortDir = 1; }
      rows.sort((a, b) => {
        const av = (a[sortKey] ?? "").toString().toLowerCase();
        const bv = (b[sortKey] ?? "").toString().toLowerCase();
        if (av < bv) return -1 * sortDir;
        if (av > bv) return 1 * sortDir;
        return 0;
      });
      paintBody();
    });
    trh.appendChild(th);
  });
  thead.appendChild(trh);

  function paintBody() {
    tbody.innerHTML = "";
    if (!rows.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = columns.length;
      td.innerHTML = '<span class="muted">No rows</span>';
      tr.appendChild(td); tbody.appendChild(tr);
      return;
    }
    rows.forEach(r => {
      const tr = document.createElement("tr");
      columns.forEach(c => {
        const td = document.createElement("td");
        const v = r[c.key];
        td.textContent = v == null ? "" : (typeof v === "string" ? v : ("" + v));
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
  }

  paintBody();
  table.appendChild(thead);
  table.appendChild(tbody);
  el.appendChild(table);

  return {
    getRows: () => rows.slice(),
    setRows: (newRows) => { rows = newRows.slice(); paintBody(); }
  };
}

async function fetchAllForDataTab() {
  if (!window.currentTenantId) throw new Error("No tenant");
  const [stores, sections, employees, shifts, sectionMasters, reportingManagers, adminUsers] = await Promise.all([
    sb.from("stores").select("id, store_code, store_name, store_address, is_active, created_at").eq("tenant_id", window.currentTenantId),
    sb.from("sections").select("id, section_code, section_name, store_id, is_active, created_at").eq("tenant_id", window.currentTenantId),
    sb.from("employees").select("id, employee_code, full_name, email, status, store_id, section_id, last_working_date, created_at").eq("tenant_id", window.currentTenantId),
    sb.from("shifts").select("id, shift_code, shift_name, category, from_time, to_time, store_id, section_id, is_active, created_at").eq("tenant_id", window.currentTenantId),
    sb.from("section_masters").select("id, employee_id, section_id, employees!section_masters_employee_id_fkey(employee_code, full_name), sections!section_masters_section_id_fkey(section_code, section_name)").eq("tenant_id", window.currentTenantId),
    sb.from("reporting_managers").select("id, manager_employee_id, scope, store_id, section_id, active, created_at, employees!reporting_managers_manager_employee_id_fkey(employee_code, full_name)").eq("tenant_id", window.currentTenantId),
    sb.from("user_tenants").select("user_id, role").eq("tenant_id", window.currentTenantId).in("role", ["ADMIN", "SUPERADMIN"]),
  ]);
  const pick = (res) => {
    if (res.error) throw res.error;
    return res.data || [];
  };
  return {
    stores: pick(stores),
    sections: pick(sections),
    employees: pick(employees),
    shifts: pick(shifts),
    sectionMasters: pick(sectionMasters),
    reportingManagers: pick(reportingManagers),
    adminUsers: pick(adminUsers),
  };
}

let _dataTables = null; // holds render controllers + raw rows

async function buildDataTab() {
  const tab = document.getElementById("tabData");
  if (!tab) return;

  const [elStores, elSections, elEmployees, elSectionMasters, elReportingManagers, elAdminUsers, elShifts] = [
    "gridStores", "gridSections", "gridEmployees", "gridSectionMasters", "gridReportingManagers", "gridAdminUsers", "gridShifts"
  ].map(id => tab.querySelector("#" + id));

  const columns = {
    stores: [
      { key: "store_code", label: "Store Code" },
      { key: "store_name", label: "Name" },
      { key: "store_address", label: "Address" },
      { key: "is_active", label: "Active" },
      { key: "created_at", label: "Created" },
    ],
    sections: [
      { key: "section_code", label: "Section Code" },
      { key: "section_name", label: "Name" },
      { key: "store_id", label: "Store Id" },
      { key: "is_active", label: "Active" },
      { key: "created_at", label: "Created" },
    ],
    employees: [
      { key: "employee_code", label: "Emp Code" },
      { key: "full_name", label: "Full Name" },
      { key: "email", label: "Email" },
      { key: "status", label: "Status" },
      { key: "section_id", label: "Section ID" },
      { key: "active", label: "Active" },
      { key: "created_at", label: "Created At" },
    ],
    sectionMasters: [
      { key: "employee_info", label: "Employee" },
      { key: "section_info", label: "Section" },
    ],
    reportingManagers: [
      { key: "manager_info", label: "Manager" },
      { key: "scope", label: "Scope" },
      { key: "store_id", label: "Store ID" },
      { key: "section_id", label: "Section ID" },
      { key: "active", label: "Active" },
      { key: "created_at", label: "Created At" },
    ],
    adminUsers: [
      { key: "user_id", label: "User ID" },
      { key: "role", label: "Role" },
    ],
    shifts: [
      { key: "shift_code", label: "Shift Code" },
      { key: "shift_name", label: "Name" },
      { key: "category", label: "Category" },
      { key: "from_time", label: "From" },
      { key: "to_time", label: "To" },
      { key: "store_id", label: "Store Id" },
      { key: "section_id", label: "Section Id" },
      { key: "is_active", label: "Active" },
      { key: "created_at", label: "Created" },
    ],
  };

  const data = await fetchAllForDataTab();

  // Process section masters data to show readable names
  const processedSectionMasters = (data.sectionMasters || []).map(sm => ({
    ...sm,
    employee_info: sm.employees ? `${sm.employees.employee_code} - ${sm.employees.full_name}` : sm.employee_id,
    section_info: sm.sections ? `${sm.sections.section_code} - ${sm.sections.section_name}` : sm.section_id,
  }));

  // Process reporting managers data to show readable names
  const processedReportingManagers = (data.reportingManagers || []).map(rm => ({
    ...rm,
    manager_info: rm.employees ? `${rm.employees.employee_code} - ${rm.employees.full_name}` : rm.manager_employee_id,
  }));

  const tStores = renderTable(elStores, columns.stores, data.stores);
  const tSections = renderTable(elSections, columns.sections, data.sections);
  const tEmployees = renderTable(elEmployees, columns.employees, data.employees);
  const tSectionMasters = renderTable(elSectionMasters, columns.sectionMasters, processedSectionMasters);
  const tReportingManagers = renderTable(elReportingManagers, columns.reportingManagers, processedReportingManagers);
  const tAdminUsers = renderTable(elAdminUsers, columns.adminUsers, data.adminUsers);
  const tShifts = renderTable(elShifts, columns.shifts, data.shifts);

  _dataTables = {
    config: columns,
    raw: data,
    tables: {
      stores: tStores,
      sections: tSections,
      employees: tEmployees,
      sectionMasters: tSectionMasters,
      reportingManagers: tReportingManagers,
      adminUsers: tAdminUsers,
      shifts: tShifts
    }
  };

  // Search box (client-side filter across visible columns)
  const search = tab.querySelector("#dataSearch");
  search.oninput = () => applyFilter(search.value || "");
  tab.querySelector("#btnDataRefresh").onclick = async () => {
    const fresh = await fetchAllForDataTab();
    _dataTables.raw = fresh;

    // Process the data again for display
    const processedSectionMasters = (fresh.sectionMasters || []).map(sm => ({
      ...sm,
      employee_info: sm.employees ? `${sm.employees.employee_code} - ${sm.employees.full_name}` : sm.employee_id,
      section_info: sm.sections ? `${sm.sections.section_code} - ${sm.sections.section_name}` : sm.section_id,
    }));

    const processedReportingManagers = (fresh.reportingManagers || []).map(rm => ({
      ...rm,
      manager_info: rm.employees ? `${rm.employees.employee_code} - ${rm.employees.full_name}` : rm.manager_employee_id,
    }));

    tStores.setRows(fresh.stores);
    tSections.setRows(fresh.sections);
    tEmployees.setRows(fresh.employees);
    tSectionMasters.setRows(processedSectionMasters);
    tReportingManagers.setRows(processedReportingManagers);
    tAdminUsers.setRows(fresh.adminUsers);
    tShifts.setRows(fresh.shifts);
    applyFilter(search.value || "");
  };
  tab.querySelector("#btnDataExport").onclick = () => {
    // Export current filtered view as a single CSV (all sections appended with headers)
    const parts = [];
    const push = (name, cols, table) => {
      parts.push(name.toUpperCase());
      const headers = cols.map(c => c.key);
      const rows = table.getRows();
      parts.push(headers.join(","));
      rows.forEach(r => parts.push(headers.map(h => _csvEscape(r[h])).join(",")));
      parts.push(""); // blank line between tables
    };
    const { tables } = _dataTables;
    push("stores", columns.stores, tables.stores);
    push("sections", columns.sections, tables.sections);
    push("employees", columns.employees, tables.employees);
    push("section_masters", columns.sectionMasters, tables.sectionMasters);
    push("reporting_managers", columns.reportingManagers, tables.reportingManagers);
    push("admin_users", columns.adminUsers, tables.adminUsers);
    push("shifts", columns.shifts, tables.shifts);
    const blob = new Blob([parts.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "all_data.csv";
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  };

  function applyFilter(q) {
    const needle = q.trim().toLowerCase();
    const filterRows = (rows, cols) => {
      if (!needle) return rows;
      return rows.filter(r =>
        cols.some(c => (r[c.key] ?? "").toString().toLowerCase().includes(needle))
      );
    };
    const { raw } = _dataTables;

    // Process data for filtering
    const processedSectionMasters = (raw.sectionMasters || []).map(sm => ({
      ...sm,
      employee_info: sm.employees ? `${sm.employees.employee_code} - ${sm.employees.full_name}` : sm.employee_id,
      section_info: sm.sections ? `${sm.sections.section_code} - ${sm.sections.section_name}` : sm.section_id,
    }));

    const processedReportingManagers = (raw.reportingManagers || []).map(rm => ({
      ...rm,
      manager_info: rm.employees ? `${rm.employees.employee_code} - ${rm.employees.full_name}` : rm.manager_employee_id,
    }));

    tStores.setRows(filterRows(raw.stores, columns.stores));
    tSections.setRows(filterRows(raw.sections, columns.sections));
    tEmployees.setRows(filterRows(raw.employees, columns.employees));
    tSectionMasters.setRows(filterRows(processedSectionMasters, columns.sectionMasters));
    tReportingManagers.setRows(filterRows(processedReportingManagers, columns.reportingManagers));
    tAdminUsers.setRows(filterRows(raw.adminUsers, columns.adminUsers));
    tShifts.setRows(filterRows(raw.shifts, columns.shifts));
  }
}

// Ensure Data tab builds when opened
(function wireDataTabOpen() {
  const dash = document.getElementById("adminDashboard");
  const tryWire = () => {
    if (!dash) return setTimeout(tryWire, 200);
    dash.addEventListener("click", async (e) => {
      const btn = e.target.closest('button[data-tab="tabData"]');
      if (!btn) return;
      try { await buildDataTab(); } catch (err) { console.error("[data-tab]", err); alert(err.message || err); }
    });
  };
  tryWire();
})();



// Also build after login/role-hydration if the Data tab is already visible
window.buildDataTab = buildDataTab;
document.getElementById("section-incharge-select")?.addEventListener("change", (e) => {
  const id = e.target.value || "";
  if (!id) return;
  loadSectionFrontUI(id);
});



window.collectRosterGrid = collectRosterGridForSave;

// Hide the old Google Sheets warning banner if it exists
(function hideLegacyBanner() {
  const maybe = Array.from(document.querySelectorAll('.alert, .warning, .notice, [role="alert"]'));
  for (const el of maybe) {
    if (el.textContent?.includes("No data to save for the selected section/month")) {
      el.style.display = "none";
      break;
    }
  }
})();

// Global variables
var masterData = {
  sections: [],
  stores: [],
  shifts: [],
  employees: [],
  shiftAssignments: {}
};

let _promptInFlight = false;
let _lastPromptAt = 0;
const PROMPT_BACKOFF_MS = 10 * 60 * 1000; // 10 minutes
let _fedcmSuppressed = false; // session flag

const AUTH_EMAIL_KEY = 'roster.authEmail';

var isGapiInitialized = false;
var isSignedIn = false;
var accessToken = null;
const APPS_SCRIPT_URL = 'https://sparkling-limit-7741.payroll-infinitysolutions.workers.dev/'; // ends with /exec
const WEB_CLIENT_ID = "675653918760-o0bvr5fc3gqh40610uvl9q8bet1m22op.apps.googleusercontent.com"; // reuse your existing Web "OAuth client ID"
let lastIdToken = null;            // holds the Google ID token (identity only)

// Roster store: per section â†’ per month (YYYY-MM) â†’ per weekIndex â†’ per employee â†’ per day
// day keys are "Mon".."Sun"; values = { code, name, fromTime, toTime }
window.roster = {};
function monthKey(year, m1) { return `${year}-${String(m1).padStart(2, "0")}`; }

window._monthCache = window._monthCache || {};
function _monthKey(sectionCode, year, m1) {
  return `${String(sectionCode).trim()}|${year}-${String(m1).padStart(2, '0')}`;
}

// Your API credentials
var API_KEY = 'AIzaSyANxsFfay4QtMRvwKJaBE1o3fiSJ6tzj9E';
var CLIENT_ID = '675653918760-o0bvr5fc3gqh40610uvl9q8bet1m22op.apps.googleusercontent.com';

// Initialize when page loads
document.addEventListener('DOMContentLoaded', function () {
  console.log('DOM loaded, starting initialization...');
  initializeApp();
});


async function initializeApp() {
  console.log('Starting app initialization (Supabase)...');

  const { data: { session } } = await sb.auth.getSession();

  const hasHydrate = typeof window.hydrateTenantAndRole === 'function';
  const hasInvite = typeof window.maybeAcceptInvite === 'function';

  if (session?.user) {
    if (hasHydrate) {
      await window.hydrateTenantAndRole();
    } else {
      console.warn('hydrateTenantAndRole not yet defined; skipping for now.');
    }

    // ðŸ‘‡ these 3 are now safe even if defined later
    window.showProvisionBoxes?.();
    window.toggleAdminDashboard?.();
    await window.bootAdminArea?.();

    if (hasInvite) {
      await window.maybeAcceptInvite();
    }
  }

  await loadMastersFromSupabase();
  await window.populateDropdowns?.();

  console.log('Application initialized successfully (Supabase)');
}

async function loadMastersFromSupabase() {
  if (!window.currentTenantId) {
    console.warn("No tenant yet; masters will load after login.");
    return;
  }
  const [stores, sections, employees, shifts] = await Promise.all([
    sb.from('stores').select('id, store_code, store_address').eq('tenant_id', window.currentTenantId).eq('is_active', true),
    sb.from('sections').select('id, section_code, section_name, store_id').eq('tenant_id', window.currentTenantId).eq('is_active', true),
    sb.from('employees').select('id, employee_code, full_name, store_id, section_id, status, last_working_date').eq('tenant_id', window.currentTenantId),
    sb.from('shifts').select('id, shift_code, shift_name, store_id, section_id, category, from_time, to_time').eq('tenant_id', window.currentTenantId).eq('is_active', true)
  ]);
  const sStores = stores.data || [];
  const sSections = sections.data || [];
  const sEmployees = employees.data || [];
  const sShifts = shifts.data || [];
  masterData = window.masterData || {};
  masterData.stores = sStores.map(r => ({ code: r.store_code, address: r.store_address }));
  masterData.sections = sSections.map(r => ({ sectionCode: r.section_code, sectionName: r.section_name || '', store_id: r.store_id }));
  masterData.employees = sEmployees
    .filter(e => (e.status || '').toUpperCase() === 'ACTIVE')
    .map(e => ({ code: e.employee_code || '', name: e.full_name, storeCode: null, sectionCode: null, lastWorkingTS: e.last_working_date ? new Date(e.last_working_date).getTime() : 0 }));
  masterData.shifts = sShifts.map(s => ({ code: s.shift_code, name: s.shift_name, sectionCode: null, fromTime: s.from_time, toTime: s.to_time }));
  masterData.shiftsBySection = masterData.shiftsBySection || {};
  window.masterData = masterData;
  console.log('[Supabase masters]', { stores: sStores.length, sections: sSections.length, employees: sEmployees.length, shifts: sShifts.length });
}
if (!window.__wiredShiftChange) {
  document.addEventListener('change', function (e) {
    var sel = e.target;
    if (!sel || !sel.classList || !sel.classList.contains('shift-select')) return;

    var emp = (sel.dataset.emp || '').trim();
    var day = (sel.dataset.day || '').trim();          // "Mon", "Tue", ...
    var date = Number(sel.dataset.date || 0);           // 1..31
    var sec = (sel.dataset.section || '').trim();
    var year = Number(sel.dataset.year || 0);
    var m1 = Number(sel.dataset.month1 || 0);

    var opt = sel.selectedOptions && sel.selectedOptions[0];
    var code = (sel.value || '').trim();                // shift code (value)
    var name = opt ? (opt.dataset.name || '') : '';     // from <option data-name>
    var from = opt ? (opt.dataset.from || '') : '';
    var to = opt ? (opt.dataset.to || '') : '';

    // Prepare roster buckets
    var ymKey = year + '-' + String(m1).padStart(2, '0');
    window.roster = window.roster || {};
    var bySection = window.roster[sec] = window.roster[sec] || {};
    var byMonth = bySection[ymKey] = bySection[ymKey] || { weeks: {} };

    // Current week index (set in loadSectionData)
    var weekIdx = (window.currentWeek && window.currentWeek.index) || 1;

    byMonth.weeks[weekIdx] = byMonth.weeks[weekIdx] || {};
    byMonth.weeks[weekIdx][emp] = byMonth.weeks[weekIdx][emp] || {};

    // Store the daily selection (this is what the backend expects)
    byMonth.weeks[weekIdx][emp][day] = {
      date: date,
      code: code,
      name: name,
      fromTime: from,
      toTime: to
    };
  });
  window.__wiredShiftChange = true;
}

function _esc(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

// function connectToGoogleDrive() {
//     console.log('Connect to Google Drive button clicked');
//     showAlert('Initializing Google Drive connection...', 'success');
//     initializeGoogleAPI();
// }

function initializeGoogleAPI() {
  console.log('Initializing Google Identity Services...');

  // Check if gapi is available
  if (typeof gapi === 'undefined') {
    console.error('Google API (gapi) not loaded');
    showAlert('error', 'Google API not loaded. Please refresh the page and try again.');
    return;
  }

  // Check if google (for Identity Services) is available
  if (typeof google === 'undefined') {
    console.error('Google Identity Services not loaded');
    showAlert('error', 'Google Identity Services not loaded. Please refresh the page and try again.');
    return;
  }

  // Initialize Google API client
  gapi.load('client', function () {
    console.log('Google API client loaded');
    gapi.client.init({
      apiKey: API_KEY,
      discoveryDocs: [
        'https://www.googleapis.com/discovery/v1/apis/drive/v3/rest',
        'https://www.googleapis.com/discovery/v1/apis/sheets/v4/rest'
      ]
    }).then(function () {
      console.log('Google API Client initialized');
      isGapiInitialized = true;
      showGoogleSignInButton();
    }).catch(function (error) {
      console.error('Error initializing Google API Client:', error);
      showAlert('error', 'Error initializing Google API: ' + (error.details || error.message || 'Unknown error'));
    });
  });
}

function showGoogleSignInButton() {
  var container = document.getElementById('shift-grid-container');
  container.innerHTML = '<div style="text-align: center; padding: 30px; background: #e8f4fd; border-radius: 10px; margin: 20px 0;">' +
    '<h3 style="color: #2c3e50; margin-bottom: 20px;">Google Drive Authentication Required</h3>' +
    '<p style="margin-bottom: 20px; color: #666;">Sign in to access your master data files and load all 17+ sections</p>' +
    '<div id="google-signin-button" style="margin: 20px 0;"></div>' +
    '<p style="color: #666; font-size: 0.9rem;">You will be redirected to Google for secure authentication</p>' +
    '<div style="margin-top: 20px; padding: 15px; background: #fff3cd; border-radius: 5px;">' +
    '<strong>Expected Result:</strong> 17+ section in-charges will load from your Section Master file' +
    '</div>' +
    '</div>';

  // Initialize Google Sign-In button
  google.accounts.id.initialize({
    client_id: CLIENT_ID,
    callback: handleGoogleSignIn
  });

  // Request access token for Drive API
  var tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: [
      'https://www.googleapis.com/auth/drive.readonly',  // list/download existing masters
      'https://www.googleapis.com/auth/drive.file',      // create/update new files by this app
      'https://www.googleapis.com/auth/spreadsheets'     // write to Sheets
    ].join(' '),
    callback: function (response) {
      if (response.access_token) {
        accessToken = response.access_token;
        gapi.client.setToken({ access_token: accessToken });
        isSignedIn = true;
        showAlert('success', 'Successfully authenticated! Loading your data with 17+ sections...');
        loadMasterDataFromDrive();
      }
    }
  });

  // Add sign-in button
  container.querySelector('#google-signin-button').innerHTML =
    '<button class="btn btn-primary" onclick="requestGoogleAccess()" style="font-size: 1.2rem; padding: 15px 30px;">' +
    'Sign In to Google Drive' +
    '</button>';

  // Store token client globally
  window.tokenClient = tokenClient;
}

function handleGoogleSignIn(response) {
  console.log('Google Sign-In response:', response);
}

function requestGoogleAccess() {
  if (window.tokenClient) {
    window.tokenClient.requestAccessToken();
  } else {
    showAlert('Google authentication not ready. Please try again.', 'error');
  }
}

function loadMasterDataFromDrive() {
  if (!isSignedIn || !accessToken) {
    showAlert('Please sign in to Google Drive first.', 'error');
    return;
  }

  console.log('Loading master data from Google Drive...');
  showAlert('Searching for your master data files...', 'success');

  findFilesInDrive().then(function (files) {
    console.log('Found files:', files);

    var fileMap = {};
    for (var i = 0; i < files.length; i++) {
      var file = files[i];
      if (file.name.indexOf('Store Master') !== -1) fileMap.storeFile = file;
      if (file.name.indexOf('Section Master') !== -1) fileMap.sectionFile = file;
      if (file.name.indexOf('Shift Master') !== -1) fileMap.shiftFile = file;
      if (file.name.indexOf('Employee Master') !== -1) fileMap.employeeFile = file;
    }

    console.log('File mapping:', fileMap);

    if (!fileMap.sectionFile) {
      showAlert('Section Master file not found in Google Drive!', 'error');
      return;
    }

    showAlert('Files found! Downloading and processing...', 'success');
    processGoogleDriveFiles(fileMap);

  }).catch(function (error) {
    console.error('Error finding files:', error);
    showAlert('Error finding files in Google Drive: ' + error.message, 'error');
  });
}




function findFilesInDrive() {
  console.log('Searching for master data files in folder structure...');

  // First, find the "Back to Source-Payroll" folder
  return gapi.client.drive.files.list({
    q: "name='Back to Source-Payroll' and mimeType='application/vnd.google-apps.folder'",
    fields: 'files(id, name)'
  }).then(function (folderResponse) {
    console.log('Folder search result:', folderResponse.result.files);

    if (folderResponse.result.files.length > 0) {
      var folderId = folderResponse.result.files[0].id;
      console.log('Found folder ID:', folderId);
      window.masterFolderId = folderId;

      // Search for master files in this specific folder
      var query = "parents in '" + folderId + "' and (mimeType='application/vnd.google-apps.spreadsheet' or mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')";

      return gapi.client.drive.files.list({
        q: query,
        fields: 'files(id, name, mimeType)',
        orderBy: 'name'
      }).then(function (filesResponse) {
        console.log('Files found in folder:', filesResponse.result.files);
        return filesResponse.result.files;
      });
    } else {
      // Fallback: search for files by name across all locations
      console.log('Folder not found, searching by file names...');
      var queries = [
        "name='Employee Master Cum Database'",
        "name='Section Master'",
        "name='Shift Master'",
        "name='Store Master'"
      ];

      // Search for each file individually
      var searchPromises = queries.map(function (query) {
        return gapi.client.drive.files.list({
          q: query + " and (mimeType='application/vnd.google-apps.spreadsheet' or mimeType='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')",
          fields: 'files(id, name, mimeType)'
        });
      });

      return Promise.all(searchPromises).then(function (responses) {
        var allFiles = [];
        responses.forEach(function (response) {
          allFiles = allFiles.concat(response.result.files);
        });
        console.log('Files found by name search:', allFiles);
        return allFiles;
      });
    }
  });
}

// --- LWD helper: robustly convert various sheet cell formats to a local-midnight timestamp (ms)
function parseDateToTS(v) {
  if (v == null) return 0;

  // Already a Date
  if (Object.prototype.toString.call(v) === "[object Date]" && !isNaN(v.valueOf())) {
    const d = new Date(v.getFullYear(), v.getMonth(), v.getDate());
    return d.getTime();
  }

  // Excel serial number (days since 1899-12-30, ignoring time-of-day)
  if (typeof v === "number" && isFinite(v)) {
    const days = Math.floor(v);
    const base = new Date(1899, 11, 30); // 1899-12-30
    return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days).getTime();
  }

  // String normalization
  const s = String(v).trim();
  if (!s) return 0;

  // ISO-like: 2025-08-31 or 2025/08/31
  let m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
  if (m) {
    const y = +m[1], mo = +m[2], d = +m[3];
    if (y && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return new Date(y, mo - 1, d).getTime();
    }
  }

  // Day-first or Month-first with slashes/dashes: 31/08/2025 or 08/31/2025, 31-08-2025, etc.
  m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2,4})$/);
  if (m) {
    let a = +m[1], b = +m[2], y = +m[3];
    if (y < 100) y += 2000; // '25' => 2025
    // Heuristic: if first > 12 â†’ D/M/Y, else if second > 12 â†’ M/D/Y, else assume D/M/Y
    if (a > 12) { // D/M/Y
      return new Date(y, b - 1, a).getTime();
    } else if (b > 12) { // M/D/Y
      return new Date(y, a - 1, b).getTime();
    } else { // ambiguous -> prefer D/M/Y (common in IN/UK)
      return new Date(y, b - 1, a).getTime();
    }
  }

  // Month name: 31 Aug 2025 / Aug 31, 2025
  m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{2,4})$/) || s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{2,4})$/);
  if (m) {
    const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    let d, moName, y;
    if (isNaN(+m[1])) { // "Aug 31, 2025"
      moName = m[1].slice(0, 3).toLowerCase(); d = +m[2]; y = +m[3];
    } else {           // "31 Aug 2025"
      d = +m[1]; moName = m[2].slice(0, 3).toLowerCase(); y = +m[3];
    }
    if (y < 100) y += 2000;
    const mo = months.indexOf(moName) + 1;
    if (mo >= 1 && d >= 1 && d <= 31) return new Date(y, mo - 1, d).getTime();
  }

  // Fallback: let JS try; but normalize to local midnight
  const tryD = new Date(s);
  if (!isNaN(tryD.valueOf())) {
    return new Date(tryD.getFullYear(), tryD.getMonth(), tryD.getDate()).getTime();
  }

  return 0; // unknown
}



function processGoogleDriveFiles(fileMap) {
  var processedCount = 0;
  var totalFiles = Object.keys(fileMap).length;

  function excelTimeToTime(excelTime) {
    if (!excelTime || isNaN(excelTime)) return '00:00';
    var totalMinutes = Math.round(excelTime * 24 * 60);
    var hours = Math.floor(totalMinutes / 60);
    var minutes = totalMinutes % 60;
    return (hours < 10 ? '0' + hours : hours) + ':' + (minutes < 10 ? '0' + minutes : minutes);
  }

  function onFileProcessed() {
    processedCount++;
    if (processedCount === totalFiles) {
      console.log('All files processed successfully');
      showAlert('Successfully loaded ' + masterData.sections.length + ' sections from Google Drive!', 'success');
      populateDropdowns();
      document.getElementById('shift-grid-container').innerHTML = '';
    }
  }

  // Process each file
  if (fileMap.sectionFile) {
    downloadAndProcessFile(fileMap.sectionFile.id, function (data) {
      masterData.sections = data.map(function (section) {
        return {
          sectionCode: section.Section_Code,
          inchargeEmployeeCode: section.Section_Incharge_Employee_Code,
          sectionName: section.Section,
          inchargeEmployeeName: section['Employee Name']
        };
      });
      console.log('Sections loaded:', masterData.sections.length);
      onFileProcessed();
    });
  }

  if (fileMap.storeFile) {
    downloadAndProcessFile(fileMap.storeFile.id, function (data) {
      masterData.stores = data.map(function (store) {
        return {
          code: store.Store_Code,
          address: store.Store_Address || store.Store_Adderss
        };
      });
      console.log('Stores loaded:', masterData.stores.length);
      onFileProcessed();
    });
  }

  // SHIFT MASTER
  if (fileMap.shiftFile) {
    downloadAndProcessFile(fileMap.shiftFile.id, function (data) {
      // tolerant mapping & normalization
      function pick(o) { for (var i = 1; i < arguments.length; i++) { var k = arguments[i]; if (o[k] !== undefined && o[k] !== "") return o[k]; } return ""; }

      masterData.shifts = data.map(function (r) {
        return {
          storeCode: (pick(r, "Store_Code", "Store Code", "Store") || "").trim(),
          sectionCode: (pick(r, "Section_Code", "Section Code", "Section") || "").trim(),
          category: (pick(r, "Category") || "").trim(),
          shiftCode: (pick(r, "Shift_Code", "Shift Code") || "").trim(),
          shiftName: (pick(r, "Shift_Name", "Shift Name") || "").trim(),
          fromTime: (pick(r, "From_Time", "From", "Start") || "").trim(),
          toTime: (pick(r, "To_Time", "To", "End") || "").trim()
        };
      });

      console.log("Shifts loaded:", masterData.shifts.length);

      // Build a fast index: sectionCode -> [shifts]
      masterData.shiftsBySection = masterData.shifts.reduce(function (acc, s) {
        var key = (s.sectionCode || "").trim();
        if (!key) return acc;
        (acc[key] = acc[key] || []).push(s);
        return acc;
      }, {});

      onFileProcessed();
    });
  }


  if (fileMap.employeeFile) {

    function parseLwdToTS(v) {
      if (v == null || v === '') return 0;
      // Excel serial number?
      if (!isNaN(v) && isFinite(v)) {
        const days = Number(v);
        // Excel epoch (1900-01-00), JS ms:
        const excelEpoch = new Date(Date.UTC(1899, 11, 30)).getTime();
        return Math.floor(excelEpoch + days * 86400000);
      }
      const s = String(v).trim();
      // YYYY-MM-DD (or DD/MM/YYYY / DD-MM-YYYY)
      let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
      if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
      m = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
      if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
      // Fallback: Date parser
      const dt = new Date(s);
      return isNaN(dt) ? 0 : dt.getTime();
    }
    downloadAndProcessFile(fileMap.employeeFile.id, function (data) {
      masterData.employees = data.filter(function (emp) {
        // normalize and accept common variants for "Status"
        var statusRaw =
          (emp.Status || emp['Employment Status'] || emp['Employee Status'] || emp['Emp Status'] || '')
            .toString().trim().toLowerCase();
        // Treat empty status as active (adjust if you want stricter behavior)
        var isActive = (statusRaw === '' || statusRaw === 'active' || statusRaw === 'working' || statusRaw === 'on roll');
        return isActive;
      }).map(function (emp) {
        function pick(obj) {
          for (var i = 1; i < arguments.length; i++) {
            var k = arguments[i];
            if (obj[k] !== undefined && obj[k] !== '') return obj[k];
          }
          return '';
        }
        const lwdRaw = pick(
          emp,
          'Last Working Date', 'Last_Working_Date', 'LWD',
          'Last Day', 'Exit Date', 'Relieving Date'
        );
        const lastWorkingTS = parseDateToTS(lwdRaw);

        return {
          code: pick(emp, 'Code', 'Employee Code', 'Emp Code'),
          name: pick(emp, 'Employee Name', 'Name', 'Emp Name'),
          workLocation: pick(emp, 'Work Location', 'Location'),
          storeAddress: pick(emp, 'Store_Address', 'Store Address'),
          category: pick(emp, 'Category', 'Dept Category'),
          designation: pick(emp, 'Designation', 'Designations', 'Role'),
          department: pick(emp, 'Department', 'Dept'),
          storeCode: pick(emp, 'Store_Code', 'Store Code', 'Store'),
          sectionCode: pick(emp, 'Section_Code', 'Section Code', 'Section'),

          // ðŸ”¹ NEW: expose to UI logic
          lastWorkingTS: lastWorkingTS || 0,
          lastWorkingRaw: lwdRaw || ''
        };
      });

      console.log('Employees loaded:', masterData.employees.length);
      var missing = masterData.employees.filter(function (e) { return !e.sectionCode; }).slice(0, 3);
      if (missing.length) console.warn('Employees missing Section_Code sample:', missing);
      onFileProcessed();
    });
  }
}

// Robust CSV parser: handles commas, quotes, and newlines inside quoted fields
function parseCSV(text) {
  var rows = [], row = [], field = '';
  var inQuotes = false;

  // Strip BOM if present
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

  for (var i = 0; i < text.length; i++) {
    var ch = text[i];

    if (ch === '"') {
      // If we're in quotes and next char is also a quote, it's an escaped quote
      if (inQuotes && text[i + 1] === '"') { field += '"'; i++; }
      else { inQuotes = !inQuotes; }
    } else if (ch === ',' && !inQuotes) {
      row.push(field); field = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      // Handle CRLF and LF
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      // push row if it has any content
      if (row.length && row.some(function (v) { return v !== ''; })) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  // push last field/row
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function downloadAndProcessFile(fileId, callback) {
  console.log('Downloading and processing file:', fileId);

  // For Google Sheets, export directly as CSV (simpler and more reliable)
  gapi.client.drive.files.export({
    fileId: fileId,
    mimeType: 'text/csv'
  }).then(function (response) {
    console.log('CSV export successful');

    // Parse CSV data - response.body contains the CSV text
    var csvData = response.body;
    console.log('CSV data length:', csvData.length);
    console.log('First 200 chars:', csvData.substring(0, 200));

    // Parse entire CSV safely (handles embedded newlines)
    var rows = parseCSV(csvData);
    if (!rows || rows.length === 0) {
      showAlert('No data found in CSV.', 'error');
      callback([]);
      return;
    }

    // Headers are the first row
    var headers = rows[0].map(function (h) { return (h || '').trim(); });
    console.log('CSV Headers:', headers);

    // Build objects for each remaining row
    var data = [];
    for (var r = 1; r < rows.length; r++) {
      var rowArr = rows[r];
      if (!rowArr || rowArr.length === 0) continue;
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        var key = headers[c];
        if (!key) continue;
        obj[key] = (rowArr[c] !== undefined ? rowArr[c] : '');
      }
      // Skip completely empty rows
      if (Object.values(obj).some(function (v) { return String(v).trim() !== ''; })) {
        data.push(obj);
      }
    }

    console.log('Parsed CSV data rows:', data.length);
    if (data.length > 0) console.log('Sample row:', data[0]);

    callback(data);

  }).catch(function (error) {
    console.error('CSV export failed:', error);
    showAlert('Error downloading file: ' + (error.message || 'Export failed'), 'error');
  });
}

// Helper function to properly parse CSV lines (handles quotes and commas)
function parseCSVLine(line) {
  var result = [];
  var current = '';
  var inQuotes = false;

  for (var i = 0; i < line.length; i++) {
    var char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        // Escaped quote
        current += '"';
        i++; // Skip next quote
      } else {
        // Toggle quote state
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      // End of field
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }

  // Add the last field
  result.push(current.trim());

  return result;
}

function refreshDataFromDrive() {
  showAppLoading('Refreshing data-¦');
  if (!isSignedIn) {
    showAlert('Please connect to Google Drive first.', 'error');
    return;
  }

  showAlert('Refreshing data from Google Drive...', 'success');
  loadMasterDataFromDrive();
}

function loadSampleData() {
  console.log('Loading sample data...');

  masterData.sections = [
    {
      sectionCode: "CWB_CHD_2_F",
      inchargeEmployeeCode: "BTS268",
      sectionName: "F&B",
      inchargeEmployeeName: "Ritvik"
    },
    {
      sectionCode: "BTS_CHD_1_F",
      inchargeEmployeeCode: "BTS018",
      sectionName: "F&B",
      inchargeEmployeeName: "Gaurav Chadda"
    },
    {
      sectionCode: "BTS_CHD_1_K",
      inchargeEmployeeCode: "BTS020",
      sectionName: "KITCHEN",
      inchargeEmployeeName: "Pradeep Kumar"
    },
    {
      sectionCode: "CWB_CHD_2_K",
      inchargeEmployeeCode: "BTS269",
      sectionName: "KITCHEN",
      inchargeEmployeeName: "Naresh"
    }
  ];

  masterData.stores = [
    {
      code: "CWB_CHD_2",
      address: "CAFE WELL BEING, SECTOR-22, CHANDIGARH"
    },
    {
      code: "BTS_CHD_1",
      address: "BACK TO SOURCE PRIVATE LTD, SECTOR-17, CHANDIGARH"
    }
  ];

  masterData.employees = [
    {
      code: "BTS268",
      name: "Ritvik",
      category: "F&B",
      designation: "SECTION INCHARGE",
      storeCode: "CWB_CHD_2",
      sectionCode: "CWB_CHD_2_F"
    },
    {
      code: "BTS018",
      name: "Gaurav Chadda",
      category: "F&B",
      designation: "SECTION INCHARGE",
      storeCode: "BTS_CHD_1",
      sectionCode: "BTS_CHD_1_F"
    },
    {
      code: "BTS020",
      name: "Pradeep Kumar",
      category: "KITCHEN",
      designation: "SECTION INCHARGE",
      storeCode: "BTS_CHD_1",
      sectionCode: "BTS_CHD_1_K"
    },
    {
      code: "BTS269",
      name: "Naresh",
      category: "KITCHEN",
      designation: "SECTION INCHARGE",
      storeCode: "CWB_CHD_2",
      sectionCode: "CWB_CHD_2_K"
    },
    {
      code: "EMP001",
      name: "Rajesh Sharma",
      category: "F&B",
      designation: "SERVER",
      storeCode: "BTS_CHD_1",
      sectionCode: "BTS_CHD_1_F"
    },
    {
      code: "EMP002",
      name: "Priya Singh",
      category: "F&B",
      designation: "BARISTA",
      storeCode: "BTS_CHD_1",
      sectionCode: "BTS_CHD_1_F"
    },
    {
      code: "EMP003",
      name: "Sunil Kumar",
      category: "KITCHEN",
      designation: "COOK",
      storeCode: "BTS_CHD_1",
      sectionCode: "BTS_CHD_1_K"
    },
    {
      code: "EMP004",
      name: "Amit Verma",
      category: "KITCHEN",
      designation: "CHEF",
      storeCode: "CWB_CHD_2",
      sectionCode: "CWB_CHD_2_K"
    }
  ];

  masterData.shifts = [
    {
      code: "CWB_CHD_2_F1",
      store: "CWB_CHD_2",
      category: "F&B",
      sectionCode: "CWB_CHD_2_F",
      name: "F1",
      fromTime: "08:30",
      toTime: "17:30"
    },
    {
      code: "CWB_CHD_2_F2",
      store: "CWB_CHD_2",
      category: "F&B",
      sectionCode: "CWB_CHD_2_F",
      name: "F2",
      fromTime: "12:00",
      toTime: "21:00"
    },
    {
      code: "BTS_CHD_1_F1",
      store: "BTS_CHD_1",
      category: "F&B",
      sectionCode: "BTS_CHD_1_F",
      name: "F1",
      fromTime: "08:30",
      toTime: "17:30"
    },
    {
      code: "BTS_CHD_1_F2",
      store: "BTS_CHD_1",
      category: "F&B",
      sectionCode: "BTS_CHD_1_F",
      name: "F2",
      fromTime: "14:00",
      toTime: "23:00"
    },
    {
      code: "BTS_CHD_1_K1",
      store: "BTS_CHD_1",
      category: "KITCHEN",
      sectionCode: "BTS_CHD_1_K",
      name: "K1",
      fromTime: "09:00",
      toTime: "18:00"
    },
    {
      code: "CWB_CHD_2_K1",
      store: "CWB_CHD_2",
      category: "KITCHEN",
      sectionCode: "CWB_CHD_2_K",
      name: "K1",
      fromTime: "09:00",
      toTime: "18:00"
    }
  ];

  masterData.shiftAssignments = {};
  console.log('Sample data loaded successfully');
}

async function populateDropdowns() {
  try {
    console.log("Populating dropdowns...");

    // --- Section In-charge dropdown ---
    var sectionSelect =
      document.getElementById("sectionInchargeSelect") ||
      document.getElementById("section-incharge-select");
    if (!sectionSelect) {
      console.warn("sectionInchargeSelect not found in DOM.");
      return;
    }

    // Clear old options
    sectionSelect.innerHTML = "";

    if (!masterData || !Array.isArray(masterData.sections) || masterData.sections.length === 0) {
      console.warn("No sections available to populate.");
    } else {
      console.log("Adding sections to dropdown...");

      // helper to tolerate header variants and cases
      function pick(o) {
        for (var i = 1; i < arguments.length; i++) {
          var k = arguments[i];
          if (o[k] !== undefined && o[k] !== null && String(o[k]).trim() !== "") return String(o[k]).trim();
        }
        return "";
      }

      var seen = Object.create(null);
      var options = [];
      var skipped = 0;

      masterData.sections.forEach(function (row) {
        // Be robust to variants / cases
        var sectionCode = pick(
          row,
          "Section_Code", "Section Code", "SECTION_CODE", "section_code", "sectionCode", "Section"
        );
        // Prefer explicit name, fall back to empty
        var secName = pick(row, "Section", "SECTION", "Dept Section", "Department");
        // In-charge's display name if present
        var incharge = pick(row, "Employee Name", "Section Incharge", "Section_Incharge", "Section In-charge", "Incharge", "In-charge");

        if (!sectionCode) { skipped++; return; }
        if (seen[sectionCode]) return;  // de-dupe
        seen[sectionCode] = true;

        var label = (incharge ? incharge : "Incharge") +
          " (" + sectionCode + ")" +
          (secName ? (" - " + secName) : "");

        options.push({ value: sectionCode, label: label });
      });

      // Optional: sort for nicer UX
      options.sort(function (a, b) { return a.label.localeCompare(b.label); });

      // Populate the select
      options.forEach(function (opt) {
        var o = document.createElement("option");
        o.value = opt.value;          // âœ… Section_Code as value
        o.textContent = opt.label;
        sectionSelect.appendChild(o);
      });

      console.log("Total options in dropdown:", sectionSelect.options.length);
      if (sectionSelect.options.length === 0) {
        // Help debug quickly if still empty
        var first = masterData.sections[0] || {};
        console.warn("No section options created. First row keys:", Object.keys(first));
        console.warn("Sample first row object:", first);
        console.warn("Skipped rows (missing Section_Code):", skipped);
      }
    }

    // Change handler: always pass the selected Section_Code (week-aware)
    sectionSelect.addEventListener("change", async (e) => {
      const year = getUIYear(), m1 = getUIMonth();
      const currentWeek = ensureWeekDef(year, m1);
      await loadSectionData((e.target.value || "").trim(), currentWeek, year, m1);
    });

    // Pick first valid section automatically (no render yet; we-™ll render after weeks are built)
    var initialValue = "";
    for (var i = 0; i < sectionSelect.options.length; i++) {
      var v = (sectionSelect.options[i].value || "").trim();
      if (v) {
        sectionSelect.selectedIndex = i;
        initialValue = v;
        break;
      }
    }

    // --- Month dropdown (keep your existing id) ---
    var monthSelect =
      document.getElementById("monthSelect") ||
      document.getElementById("month-select");
    if (monthSelect) {
      monthSelect.innerHTML = "";
      var monthNames = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
      ];
      var now = new Date();
      for (var m = 0; m < 12; m++) {
        var opt = document.createElement("option");
        opt.value = String(m + 1).padStart(2, "0"); // "01".."12"
        opt.textContent = monthNames[m];
        monthSelect.appendChild(opt);
      }
      // preselect current month
      monthSelect.value = String(now.getMonth() + 1).padStart(2, "0");
      console.log("Month dropdown populated");
    } else {
      console.warn("monthSelect not found in DOM (skipping month population).");
    }

    console.log("Dropdown population completed");
  } catch (err) {
    console.error("populateDropdowns error:", err);
    if (typeof showAlert === "function") {
      showAlert("Failed to populate dropdowns: " + err.message, "error");
    }
  }

  // ---- Outside the try/catch: wire Month/Year/Week and do one safe first render ----

  // Hook Month + Year changes
  const mSel = document.getElementById("monthSelect") || document.getElementById("month-select");
  const ySel = document.getElementById("yearSelect") || document.getElementById("year-select");
  if (mSel) mSel.addEventListener("change", onMonthOrYearChanged);
  if (ySel) ySel.addEventListener("change", onMonthOrYearChanged);

  // Week change (wire once)
  const wSel = document.getElementById("weekSelect") || document.getElementById("week-select");
  if (wSel && !wSel.__wired) {
    wSel.addEventListener("change", async () => {
      const year = getUIYear();
      const m1 = getUIMonth();

      // Do NOT rebuild weeks here; just map the selected value to the precomputed weeks.
      const weeks = getWeeksOfMonth(year, m1);
      const idx = parseInt(wSel.value, 10) || 1;
      const currentWeek = weeks.find(w => w.index === idx) || weeks[0];

      const secSel =
        document.getElementById("sectionInchargeSelect") ||
        document.getElementById("section-incharge-select");
      wSel.value = String(currentWeek.index); // keep the dropdown text in sync
      if (secSel && secSel.value) {
        await loadSectionData(secSel.value.trim(), currentWeek, year, m1);

        // Also update monthly grid if renderMonthlyAssignments exists
        if (typeof window.renderMonthlyAssignments === 'function') {
          const baseDate = new Date(Date.UTC(year, m1 - 1, 1));
          window.renderMonthlyAssignments(secSel.value, baseDate);
        }
      }
    });
    wSel.__wired = true;
  }

  // ---- Build weeks for the current month/year and do the first render (safe) ----
  const initYear = getUIYear();
  const initM1 = getUIMonth();

  const weeksNow = refreshWeekDropdown(initYear, initM1); // populates week select if present
  const secSelInit =
    document.getElementById("sectionInchargeSelect") ||
    document.getElementById("section-incharge-select");

  if (secSelInit && secSelInit.value && weeksNow.length) {
    const weekSel = document.getElementById("weekSelect") || document.getElementById("week-select");
    const currentWeek =
      (weekSel && weeksNow.find(w => String(w.index) === (weekSel.value || "1"))) ||
      ensureWeekDef(initYear, initM1);
    await loadSectionData(secSelInit.value.trim(), currentWeek, initYear, initM1);
  }
}

// --- pull saved month for a section ---
async function fetchSavedMonthFromServer(year, month1to12, sectionCode) {
  let tok = window.lastIdToken;
  if (!tok && typeof loadToken === 'function') {
    const cached = loadToken();
    if (cached?.idToken) {
      tok = cached.idToken; window.lastIdToken = tok;
      scheduleTokenRefresh?.(cached);
    }
  }
  if (!tok) throw new Error('Missing ID token');

  const url = APPS_SCRIPT_URL
    + '?action=loadMonth'
    + '&id_token=' + encodeURIComponent(tok)
    + '&year=' + encodeURIComponent(year)
    + '&month=' + encodeURIComponent(month1to12)
    + '&sectionCode=' + encodeURIComponent(sectionCode);

  const res = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' }, credentials: 'omit' });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { throw new Error('Server did not return JSON'); }
  if (!data.ok) throw new Error(data.error || 'loadMonth failed');
  return data; // { ok, roster: {EMP:{[dayNum]:code}}, empNames:{}, daysInMonth }
}

// --- merge saved month into your local store for the CURRENT WEEK only ---
function applySavedMonthToStore(saved, sectionCode, year, m1, weekDef, sectionShifts) {
  if (!saved || !saved.roster) return;

  const ymKey = `${year}-${String(m1).padStart(2, '0')}`;
  window.roster = window.roster || {};
  window.roster[sectionCode] = window.roster[sectionCode] || {};
  window.roster[sectionCode][ymKey] = window.roster[sectionCode][ymKey] || { weeks: {}, empNames: {} };
  const monthStore = window.roster[sectionCode][ymKey];

  const weekIndex = Number(weekDef && weekDef.index || 1);
  monthStore.weeks[weekIndex] = monthStore.weeks[weekIndex] || {};
  const weekStore = monthStore.weeks[weekIndex];

  // keep names
  Object.entries(saved.empNames || {}).forEach(([empCode, name]) => {
    monthStore.empNames[empCode] = monthStore.empNames[empCode] || name;
  });

  // quick index shifts by CODE
  const shiftByCode = {};
  (sectionShifts || []).forEach(s => {
    const code = s["Shift_Code"] || s.shiftCode || s.code || "";
    if (!code) return;
    shiftByCode[code] = {
      name: s["Shift_Name"] || s.shiftName || s.name || "",
      fromTime: s["From_Time"] || s.fromTime || "",
      toTime: s["To_Time"] || s.toTime || ""
    };
  });

  // map calendar date â†’ day name for the visible week
  const dateToDay = {};
  (weekDef.days || []).forEach(d => { if (d && d.date) dateToDay[d.date] = d.name; });

  // write codes into the visible week
  Object.keys(saved.roster).forEach(empCode => {
    const perEmp = saved.roster[empCode] || {};
    weekStore[empCode] = weekStore[empCode] || {};
    Object.keys(perEmp).forEach(dayNumStr => {
      const dayNum = Number(dayNumStr);
      const dayName = dateToDay[dayNum];
      if (!dayName) return;                      // only this week
      const code = String(perEmp[dayNum] || '').trim();
      if (!code) { delete weekStore[empCode][dayName]; return; }
      const meta = shiftByCode[code] || {};
      weekStore[empCode][dayName] = {
        code,
        name: meta.name || '',
        fromTime: meta.fromTime || '',
        toTime: meta.toTime || '',
        date: dayNum,
        empName: monthStore.empNames[empCode] || ''
      };
    });
  });
}

async function syncSavedMonthForView(sectionCode, weekDef, year, m1) {
  const key = _monthKey(sectionCode, year, m1);
  const FRESH_MS = 30_000; // 30s cache

  try {
    // section shifts for enrichment (labels/times)
    const sectionShifts =
      (window.masterData?.shiftsBySection?.[sectionCode]) ||
      (window.shiftsMaster || []).filter(s =>
        String(s['Section_Code'] || s.section_code || s.sectionCode || '') === sectionCode);

    const cached = window._monthCache[key];
    if (cached && (Date.now() - cached.t) < FRESH_MS) {
      applySavedMonthToStore(cached.saved, sectionCode, year, m1, weekDef, sectionShifts);
      return;
    }

    const saved = await fetchSavedMonthFromServer(year, m1, sectionCode);
    window._monthCache[key] = { t: Date.now(), saved };
    applySavedMonthToStore(saved, sectionCode, year, m1, weekDef, sectionShifts);

  } catch (e) {
    console.warn('[syncSavedMonthForView] no saved month yet or fetch failed:', e);
  }
}


async function loadSectionData(sectionCode, weekDef, year, m1, options = {}) {
  try {
    if (!sectionCode) return;

    // SECURITY: Verify section access
    const hasAccess = await window.verifySectionAccess(sectionCode);
    if (!hasAccess) {
      console.warn(`Access denied to section: ${sectionCode}`);
      showAlert("error", "You don't have permission to access this section");
      return;
    }

    // Normalize inputs
    const key = String(sectionCode).trim();
    year = year || getUIYear();
    m1 = m1 || getUIMonth();

    // Ensure we always have a valid week object
    if (!weekDef || !weekDef.days) {
      weekDef = ensureWeekDef(year, m1);
    }

    {
      const wSel = document.getElementById("weekSelect") || document.getElementById("week-select");
      if (wSel && weekDef && weekDef.index != null) {
        wSel.value = String(weekDef.index);
      }
    }

    // âœ… ADDED: remember the section & pull saved shifts for this week before rendering
    // âœ… ADDED: remember the section & pull saved shifts for this week before rendering
    // âœ… remember current section
    window.currentSectionCode = key;

    // âœ… only sync from server when we didn't just fetch it already
    const skipSync = options && options.skipSync;
    if (!skipSync) {
      await syncSavedMonthForView(key, weekDef, year, m1);
    }
    // (Make sure you have the helper defined exactly as earlier:
    // async function syncSavedMonthForView(sectionCode, weekDef, year, m1) { ... }
    // It fetches ?action=loadMonth and merges into window.roster.)

    // Aliases to datasets already loaded elsewhere
    const sections = masterData.sections || [];
    const stores = masterData.stores || [];
    const allEmps = masterData.employees || [];
    const allShifts = masterData.shifts || [];
    const shiftsBySection = masterData.shiftsBySection || {};

    // Helpers
    const norm = s => String(s || "").trim().replace(/\s+/g, " ").toUpperCase();
    const pick = (obj, ...keys) => {
      for (const k of keys) {
        if (obj && obj[k] != null && String(obj[k]).trim() !== "") return String(obj[k]).trim();
      }
      return "";
    };

    // -------- EMPLOYEES (kept as you had it, with robust keys) --------
    if (!masterData.employeesBySection) {
      masterData.employeesBySection = allEmps.reduce((map, e) => {
        const sc = pick(e, "sectionCode", "Section_Code", "Section code", "Section Code");
        const k = norm(sc);
        if (!k) return map;
        (map[k] ||= []).push(e);
        return map;
      }, {});
    }
    const nKey = norm(key);

    let employees = (masterData.employeesBySection?.[nKey]) || [];
    if (!employees.length) {
      employees = (masterData.employees || []).filter(e =>
        norm(e['Section_Code'] ?? e['sectionCode'] ?? e['Section Code']) === nKey
      );
    }
    employees = employees.map(e => ({
      ...e,
      code: e['Code'] ?? e['Employee Code'] ?? e['Employee_Code'] ?? e['Emp Code'] ?? e['Emp_Code'] ?? e['EmployeeCode'] ?? "",
      name: e['Employee Name'] ?? e['Employee_Name'] ?? e['Name'] ?? e['Employee'] ?? ""
    }));
    if (!employees.length) {
      console.warn('No employees found for Section_Code:', key,
        'Sample employee keys:', Object.keys((masterData.employees || [])[0] || {}));
    }

    // -------- SHIFTS for this section --------
    let sectionShifts = Array.isArray(shiftsBySection[key]) ? shiftsBySection[key] : [];
    if (!sectionShifts.length && Array.isArray(allShifts)) {
      sectionShifts = allShifts.filter(s => norm(pick(s, "Section_Code", "sectionCode")) === nKey);
    }

    // --- time normalizer â†’ "HH:mm" ---
    const fmtTime = (v) => {
      if (v == null || v === "") return "";
      if (typeof v === "string") {
        const s = v.trim();
        // 8:30 / 08:30 / 8.30 / 08.30
        let m = s.match(/^(\d{1,2})[:.](\d{2})$/);
        if (m) {
          const hh = String(m[1]).padStart(2, "0");
          const mm = String(m[2]).padStart(2, "0");
          return `${hh}:${mm}`;
        }
        // 8:30 AM / 12:05 pm etc.
        m = s.match(/^(\d{1,2})\s*[:.]\s*(\d{2})\s*(AM|PM)$/i);
        if (m) {
          let hh = parseInt(m[1], 10);
          const mm = String(m[2]).padStart(2, "0");
          const ampm = m[3].toUpperCase();
          if (ampm === "PM" && hh < 12) hh += 12;
          if (ampm === "AM" && hh === 12) hh = 0;
          return `${String(hh).padStart(2, "0")}:${mm}`;
        }
        // ISO date
        if (s.includes("T")) {
          const d = new Date(s);
          if (!isNaN(d.valueOf())) {
            const hh = String(d.getHours()).padStart(2, "0");
            const mm = String(d.getMinutes()).padStart(2, "0");
            return `${hh}:${mm}`;
          }
        }
        return s;
      }
      // Apps Script Date
      if (Object.prototype.toString.call(v) === "[object Date]" && !isNaN(v.valueOf())) {
        const hh = String(v.getHours()).padStart(2, "0");
        const mm = String(v.getMinutes()).padStart(2, "0");
        return `${hh}:${mm}`;
      }
      // Sheets time-number
      if (typeof v === "number" && isFinite(v)) {
        const totalMin = Math.round(v * 24 * 60);
        const hh = String(Math.floor(totalMin / 60) % 24).padStart(2, "0");
        const mm = String(totalMin % 60).padStart(2, "0");
        return `${hh}:${mm}`;
      }
      return String(v);
    };

    // key match that ignores spaces/underscore/case
    const keyOf = (obj, cands) => {
      const keys = Object.keys(obj || {});
      for (const cand of cands) {
        const nC = String(cand).replace(/[^a-z0-9]/gi, "").toLowerCase();
        for (const k of keys) {
          const nK = String(k).replace(/[^a-z0-9]/gi, "").toLowerCase();
          if (nK === nC) return k;
        }
      }
      return null;
    };
    const getVal = (obj, cands) => {
      const k = keyOf(obj, cands);
      if (!k) return "";
      const v = obj[k];
      return v == null ? "" : v;
    };

    const shiftsNorm = (sectionShifts || []).map(r => {
      const rawName = getVal(r, ["Shift_Name", "Shift Name", "shift_name", "shiftname", "name"]);
      const code = String(getVal(r, ["Shift_Code", "Shift Code", "shift_code", "shiftcode", "code"]) || "").trim();
      const ftRaw = getVal(r, ["From_Time", "From Time", "from_time", "start_time", "Start", "From"]);
      const ttRaw = getVal(r, ["To_Time", "To Time", "to_time", "end_time", "End", "To"]);

      const fromTime = fmtTime(ftRaw);
      const toTime = fmtTime(ttRaw);

      let name = String(rawName || "").trim();
      if (!name) {
        if (fromTime && toTime) name = `${fromTime}-${toTime}`;
        else if (code) name = code;
        else name = "Shift";
      }

      return {
        ...r,
        code,
        name,
        fromTime,
        toTime,
        "Shift_Code": code,
        "Shift_Name": name,
        "From_Time": fromTime,
        "To_Time": toTime
      };
    });

    // -------- SECTION INFO (unchanged) --------
    (function updateSectionInfoBox() {
      const el =
        document.getElementById("sectionInfo") ||
        document.getElementById("section-info") ||
        document.getElementById("sectionInformation") ||
        document.querySelector('input[placeholder="Section details will appear here"]') ||
        document.querySelector('textarea[placeholder="Section details will appear here"]');

      if (!el) return;

      const sectionRec = sections.find(s => pick(s, "Section_Code", "sectionCode") === String(sectionCode).trim()) || null;
      const sectionName = pick(sectionRec || {}, "Section", "SECTION", "Department");
      const inchargeName = pick(sectionRec || {}, "Employee Name", "Incharge", "In-charge", "Section_Incharge_Name");
      const inchargeCode = pick(sectionRec || {}, "Section_Incharge_Employee_Code", "Incharge_Code");

      let storeCode = "";
      const secSh = (masterData.shiftsBySection && masterData.shiftsBySection[String(sectionCode).trim()]) || [];
      if (secSh.length) storeCode = pick(secSh[0], "Store_Code", "storeCode");
      if (!storeCode) {
        const emp = (masterData.employees || []).find(e => pick(e, "Section_Code", "sectionCode") === String(sectionCode).trim());
        if (emp) storeCode = pick(emp, "Store_Code", "storeCode");
      }

      const storeRec = stores.find(st => pick(st, "Store_Code", "storeCode") === storeCode) || null;
      const storeAddress = pick(storeRec || {}, "Store_Address", "Store_Adderss");

      const info = sectionRec
        ? `${sectionName || "Section"} | Incharge: ${inchargeName || inchargeCode || "N/A"} | Store: ${storeAddress || storeCode || "N/A"}`
        : "No section details found";

      if ("value" in el) el.value = info; else el.textContent = info;
    })();

    // --- FINALIZE shift display name (belt-and-suspenders) ---
    for (const s of shiftsNorm) {
      let nm = (s.name ?? "").trim();
      if (!nm || nm.toLowerCase() === "undefined") {
        nm = (s["Shift_Name"] ?? s.shift_name ?? s.Shift ?? "").trim();
      }
      if (!nm) {
        if (s.fromTime && s.toTime) nm = `${s.fromTime}-${s.toTime}`;
        else if (s.code) nm = s.code;
        else nm = "Shift";
      }
      s.name = nm;
      s["Shift_Name"] = nm;
    }

    console.log(
      `Loading section ${key} | employees=${employees.length} | shifts=${shiftsNorm.length} | week=${weekDef ? weekDef.index : "n/a"}`
    );

    // IMPORTANT: feed normalized shifts (name/fromTime/toTime) to the grid
    createSectionShiftGrid(key, employees, shiftsNorm, weekDef, year, m1);

  } catch (err) {
    console.error("loadSectionData error:", err);
  }
}





function createSectionShiftGrid(sectionCode, employees, sectionShifts, weekDef, year, m1) {
  // ---- Safety: ensure week/year/month ----
  year = year || getUIYear();
  m1 = m1 || getUIMonth();
  if (!weekDef || !weekDef.days) {
    // uses your ensureWeekDef() helper from earlier
    weekDef = ensureWeekDef(year, m1);
  }

  window.currentWeek = weekDef;
  const lockMonday = isMondayLockedPersistent(year, m1, weekDef);
  const wholeWeekLocked = isWholeWeekLocked(year, m1, weekDef);
  const mondayLocked = isCurrentWeekMondayLocked(year, m1, weekDef);

  // LWD helpers: week start/end timestamps
  const mon = (weekDef.days || []).find(d => d.name === 'Mon' && d.date != null);
  const sun = (weekDef.days || []).find(d => d.name === 'Sun' && d.date != null);
  // const weekStartTS = mon ? new Date(mon.y, mon.m1 - 1, mon.d).getTime() : null;
  // const weekEndTS   = sun ? new Date(sun.y, sun.m1 - 1, sun.d).getTime()   : null;
  // ---- Container ----
  var containerId = "sectionShiftGrid";
  var container = document.getElementById(containerId) || (function () {
    var d = document.createElement("div");
    d.id = containerId;
    document.body.appendChild(d);
    return d;
  })();
  container.innerHTML = "";

  // ---- Roster store: section â†’ YYYY-MM â†’ weeks[index] â†’ empCode â†’ dayName ----
  window.roster = window.roster || {};
  window.roster[sectionCode] = window.roster[sectionCode] || {};
  var mKey = year + "-" + String(m1).padStart(2, "0");
  window.roster[sectionCode][mKey] = window.roster[sectionCode][mKey] || { weeks: {}, empNames: {} };
  var monthStore = window.roster[sectionCode][mKey];
  var weekIndex = Number(weekDef && weekDef.index || document.getElementById("week-select")?.value || 1);
  monthStore.weeks[weekIndex] = monthStore.weeks[weekIndex] || {};

  // ---- Header strip ----
  var header = document.createElement("div");
  header.className = "roster-head";
  header.textContent = "Section: " + sectionCode + " | Week " + weekIndex + " | " + mKey;
  container.appendChild(header);

  if (!employees || !employees.length) {
    var none = document.createElement("div");
    none.className = "roster-empty";
    none.textContent = "No employees found for this section.";
    container.appendChild(none);
    injectRosterCSS();
    return;
  }

  // ---- Helpers ----
  var days = weekDef.days; // [{name:'Mon', date: 4|null, y, m1, d}, ... 7 items]

  let weekStartTS = null, weekEndTS = null;
  if (Array.isArray(days)) {
    const firstIn = days.find(d => d && d.date != null);
    const lastIn = [...days].reverse().find(d => d && d.date != null);
    if (firstIn) weekStartTS = new Date(year, m1 - 1, firstIn.date).setHours(0, 0, 0, 0);
    if (lastIn) weekEndTS = new Date(year, m1 - 1, lastIn.date).setHours(23, 59, 59, 999);
  }

  function dayObjToTS(d) {
    return (d && d.date != null) ? Date.UTC(d.y, d.m1 - 1, d.d) : null;
  }

  var optionsHTML = '<option value="">-</option>';
  (sectionShifts || []).forEach(function (s) {
    var code = s["Shift_Code"] || s.shiftCode || s.code || "";
    var name = s["Shift_Name"] || s.shiftName || s.name || "";
    var from = s["From_Time"] || s.fromTime || "";
    var to = s["To_Time"] || s.toTime || "";
    var label = (name || code || '-') + ((from || to) ? (' (' + _esc(from) + '-' + _esc(to) + ')') : '');
    optionsHTML += '<option value="' + _esc(code) + '" data-name="' + _esc(name) +
      '" data-from="' + _esc(from) + '" data-to="' + _esc(to) + '">' +
      _esc(label) + '</option>';
  });

  function buildShiftSelect(selectedCode, disabled) {
    var sel = document.createElement("select");
    sel.className = "roster-select";
    if (disabled) sel.disabled = true;

    // keep your added class
    sel.classList.add('shift-select');

    // --- Safely set data-* only if those symbols exist in scope ---
    try {
      var empCodeForAttr = '';
      if (typeof emp !== 'undefined' && emp) {
        empCodeForAttr = String(
          emp.code ||
          emp['Employee Code'] ||
          emp['Employee_Code'] ||
          emp['Emp Code'] ||
          ''
        ).trim();
      }
      if (empCodeForAttr) sel.setAttribute('data-emp', empCodeForAttr);

      if (typeof dayName !== 'undefined' && dayName != null) sel.setAttribute('data-day', String(dayName));
      if (typeof dayDate !== 'undefined' && dayDate != null) sel.setAttribute('data-date', String(dayDate));
      if (typeof sectionCode !== 'undefined' && sectionCode != null) sel.setAttribute('data-section', String(sectionCode));
      if (typeof year !== 'undefined' && year != null) sel.setAttribute('data-year', String(year));
      if (typeof m1 !== 'undefined' && m1 != null) sel.setAttribute('data-month1', String(m1));
    } catch (e) {
      // ignore - we only set attributes when the variables are available
    }

    // blank option
    var blank = document.createElement("option");
    blank.value = "";
    blank.textContent = "-";
    sel.appendChild(blank);

    sel.innerHTML = optionsHTML;

    if (selectedCode) sel.value = selectedCode;
    return sel;
  }

  // ---- Table shell ----
  var wrap = document.createElement("div");
  wrap.className = "roster-wrap";
  var table = document.createElement("table");
  table.className = "roster-table";

  // Header row with day + date
  var thead = document.createElement("thead");
  var trh = document.createElement("tr");

  var thC = document.createElement("th");
  thC.textContent = "Emp Code";
  thC.className = "sticky-left";
  trh.appendChild(thC);

  var thN = document.createElement("th");
  thN.textContent = "Employee Name";
  thN.className = "sticky-left";
  trh.appendChild(thN);

  days.forEach(function (d) {
    var th = document.createElement("th");
    th.innerHTML = d.date
      ? d.name + '<div class="day-date">' + String(d.date).padStart(2, "0") + "</div>"
      : d.name + '<div class="day-date muted">-</div>';
    trh.appendChild(th);
  });

  var thAct = document.createElement("th");
  thAct.textContent = "";
  trh.appendChild(thAct);

  thead.appendChild(trh);
  table.appendChild(thead);

  // Body
  var tbody = document.createElement("tbody");

  // ==== INIT month & week store once per render (kept consistent with above) ====
  var ymKey = String(year) + "-" + String(m1).padStart(2, "0");
  window.roster = window.roster || {};
  window.roster[sectionCode] = window.roster[sectionCode] || {};
  window.roster[sectionCode][ymKey] = window.roster[sectionCode][ymKey] || { weeks: {}, empNames: {} };
  monthStore = window.roster[sectionCode][ymKey];
  weekIndex = Number(weekDef && weekDef.index || document.getElementById("week-select")?.value || 1);
  monthStore.weeks[weekIndex] = monthStore.weeks[weekIndex] || {};
  var weekStore = monthStore.weeks[weekIndex];

  // Stable order (optional)
  // Exclude employees if the week starts AFTER their LWD
  const filtered = (employees || []).filter(emp => {
    const ts = Number(emp.lastWorkingTS || 0);
    if (!ts || weekStartTS === null) return true;      // no LWD -> keep
    return weekStartTS <= ts;                           // keep only if week starts on/before LWD
  });

  // Stable order
  var sorted = filtered.slice().sort(function (a, b) {
    return String(a.code || "").localeCompare(String(b.code || ""));
  });

  // helper: normalize employee code
  const normEmpCode = (v) => String(v || "").replace(/\s+/g, "").toUpperCase();

  sorted.forEach(function (emp) {
    // Normalize employee code and keep a display name
    var empCodeRaw =
      emp.code ||
      emp["Employee Code"] || emp["Employee_Code"] ||
      emp["Emp Code"] || emp["Emp_Code"] ||
      emp["Code"] || "";
    var empCode = normEmpCode(empCodeRaw);
    if (!empCode) { return; } // skip rows without a usable code

    var empName = emp.name || emp["Employee Name"] || emp["Employee_Name"] || emp["Name"] || "";

    // Ensure this employee has a bucket for this week and store name once
    weekStore[empCode] = weekStore[empCode] || {};
    monthStore.empNames[empCode] = monthStore.empNames[empCode] || empName;

    var tr = document.createElement("tr");

    var tdC = document.createElement("td");
    tdC.className = "sticky-left";
    tdC.textContent = empCode; // normalized
    tr.appendChild(tdC);

    var tdN = document.createElement("td");
    tdN.className = "sticky-left";
    tdN.textContent = monthStore.empNames[empCode] || "";
    tr.appendChild(tdN);

    var selects = {};

    days.forEach(function (d) {
      var td = document.createElement("td");

      // expose these two names so buildShiftSelect can set data-attrs
      // expose these two names so buildShiftSelect can set data-attrs
      var dayName = d.name;   // e.g. "Mon"
      var dayDate = d.date;   // numeric 1..31 (or null)

      // LWD: compute per-day timestamp and whether it's after employee's LWD
      const dayTS = (dayDate != null) ? new Date(year, m1 - 1, dayDate).getTime() : 0;
      const lwdTS = Number(emp.lastWorkingTS || 0);
      const afterLwd = lwdTS && dayTS > lwdTS;

      // --- LWD gating for this employee on this day
      const empLwd = Number(emp.lastWorkingTS || 0);
      // timestamp for the cell's calendar date at 00:00
      const cellTS = (dayDate != null)
        ? new Date(year, m1 - 1, dayDate).setHours(0, 0, 0, 0)
        : null;
      // true if this cell is AFTER their LWD -> must be disabled
      const isAfterLWD = !!(empLwd && cellTS && cellTS > empLwd);

      // respect locks / out-of-month / LWD
      if (dayDate === null || wholeWeekLocked || (mondayLocked && dayName === "Mon") || isAfterLWD) {
        const preLocked = (weekStore[empCode] && weekStore[empCode][dayName] &&
          weekStore[empCode][dayName].code) || "";
        const sel = buildShiftSelect(preLocked, true);
        if (isAfterLWD) td.title = 'Inactive after Last Working Date';
        td.appendChild(sel);
        tr.appendChild(td);
        return;
      }

      // prefilled value if any (from store)
      var pre = (weekStore[empCode] && weekStore[empCode][dayName] &&
        weekStore[empCode][dayName].code) || "";

      var sel = buildShiftSelect(pre, false);

      sel.addEventListener("change", function () {
        var code = sel.value || "";
        if (!code) {
          if (weekStore[empCode]) {
            delete weekStore[empCode][dayName];
          }
          return;
        }
        // find the chosen shift
        var chosen = (sectionShifts || []).find(function (s) {
          var c = s.shiftCode || s.code || s["Shift_Code"] || "";
          return c === code;
        }) || {};

        // store what backend expects
        weekStore[empCode][dayName] = {
          code: code,
          name: chosen.shiftName || chosen.name || chosen["Shift_Name"] || "",
          fromTime: chosen.fromTime || chosen["From_Time"] || "",
          toTime: chosen.toTime || chosen["To_Time"] || "",
          date: dayDate,                               // calendar date
          empName: monthStore.empNames[empCode] || ""  // helpful on save
        };
      });

      selects[dayName] = sel;
      td.appendChild(sel);
      tr.appendChild(td);
    });

    // Subtle row actions
    var tdAct = document.createElement("td");
    tdAct.className = "row-actions";

    var btnCopy = document.createElement("button");
    btnCopy.type = "button";
    btnCopy.className = "link-btn";
    btnCopy.textContent = "Copy Monâ†’All";
    btnCopy.addEventListener("click", function () {
      var monVal = selects.Mon ? selects.Mon.value : "";
      ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].forEach(function (k) {
        var s = selects[k];
        if (s && !s.disabled) {
          s.value = monVal;
          s.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
      if (selects.Mon) {
        selects.Mon.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });

    var sep = document.createElement("span");
    sep.textContent = " Â· ";

    var btnClear = document.createElement("button");
    btnClear.type = "button";
    btnClear.className = "link-btn";
    btnClear.textContent = "Clear";
    btnClear.addEventListener("click", function () {
      Object.keys(selects).forEach(function (k) {
        var s = selects[k];
        if (s && !s.disabled) {
          s.value = "";
          s.dispatchEvent(new Event("change", { bubbles: true }));
        }
      });
    });

    tdAct.appendChild(btnCopy);
    tdAct.appendChild(sep);
    tdAct.appendChild(btnClear);
    tr.appendChild(tdAct);

    tbody.appendChild(tr);
  });

  table.appendChild(tbody);
  wrap.appendChild(table);
  container.appendChild(wrap);

  injectRosterCSS();

  // ---- CSS (inject once) ----
  function injectRosterCSS() {
    var id = "clean-roster-style";
    if (document.getElementById(id)) return;

    var css = ""
      + "#" + containerId + " .roster-head{margin:.4rem 0 .2rem;font-weight:600}"
      + "#" + containerId + " .roster-wrap{overflow:auto;border:1px solid #e5e7eb;border-radius:.5rem}"
      + "#" + containerId + " .roster-table{width:100%;border-collapse:separate;border-spacing:0;font-size:.92rem}"
      + "#" + containerId + " thead th{position:sticky;top:0;background:#f8fafc;border-bottom:1px solid #e5e7eb;padding:.35rem .5rem;text-align:center}"
      + "#" + containerId + " tbody td{border-top:1px solid #f1f5f9;padding:.3rem .4rem}"
      + "#" + containerId + " tr:nth-child(even){background:#fcfcfd}"
      + "#" + containerId + " .sticky-left{position:sticky;left:0;background:inherit;z-index:1}"
      + "#" + containerId + " td.sticky-left + td.sticky-left{left:8rem}"
      + "#" + containerId + " th:first-child, #" + containerId + " td:first-child{width:8rem;text-align:left}"
      + "#" + containerId + " th:nth-child(2), #" + containerId + " td:nth-child(2){min-width:16rem;text-align:left}"
      + "#" + containerId + " .day-date{font-size:.78rem;color:#475569;line-height:1;margin-top:.1rem}"
      + "#" + containerId + " .day-date.muted{color:#cbd5e1}"
      + "#" + containerId + " select.roster-select{width:100%;padding:.22rem .3rem;font-size:.9rem;border:1px solid #e5e7eb;border-radius:.375rem;background:#fff}"
      + "#" + containerId + " .row-actions{white-space:nowrap;text-align:right;opacity:0;transition:opacity .15s}"
      + "#" + containerId + " tr:hover .row-actions{opacity:1}"
      + "#" + containerId + " .link-btn{border:0;background:none;padding:0;margin:0;font-size:.85rem;color:#2563eb;cursor:pointer}"
      + "#" + containerId + " .link-btn:hover{text-decoration:underline}";

    var st = document.createElement("style");
    st.id = id;
    st.textContent = css;
    document.head.appendChild(st);
  }
}



async function onMonthOrYearChanged() {
  const year = getUIYear();
  const m1 = getUIMonth();
  const weeks = refreshWeekDropdown(year, m1);

  // Re-render grid for current section + selected week
  const secSel = document.getElementById("sectionInchargeSelect") || document.getElementById("section-incharge-select");
  const wSel = document.getElementById("weekSelect") || document.getElementById("week-select");
  if (secSel && secSel.value && weeks.length) {
    const currentWeek = weeks.find(w => String(w.index) === (wSel ? wSel.value : "1"));
    await loadSectionData(secSel.value, currentWeek, year, m1);
  }

  // Also update monthly grid if renderMonthlyAssignments exists
  if (typeof window.renderMonthlyAssignments === 'function' && secSel && secSel.value) {
    const baseDate = new Date(Date.UTC(year, m1 - 1, 1));
    window.renderMonthlyAssignments(secSel.value, baseDate);
  }
}

function buildMonthlyShiftMatrixFromRoster(year, m1, employees, sectionCode) {
  const weeks = getWeeksOfMonth(year, m1);
  const daysInMonth = new Date(year, m1, 0).getDate();
  const mKey = `${year}-${String(m1).padStart(2, "0")}`;

  const header = ["Emp Code", "Employee Name"];
  for (let d = 1; d <= daysInMonth; d++) header.push(String(d));
  const rows = [header];

  // stable order
  const list = (employees || []).slice().sort((a, b) => String(a.code || "").localeCompare(String(b.code || "")));

  const secStore = (window.roster[sectionCode] && window.roster[sectionCode][mKey]) || { weeks: {} };

  list.forEach(emp => {
    const row = [emp.code || "", emp.name || ""];
    for (let d = 1; d <= daysInMonth; d++) {
      const wIdx = findWeekIndexForDate(weeks, d);
      const week = secStore.weeks[wIdx] || {};
      const jsName = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][(new Date(year, m1 - 1, d)).getDay()];
      const uiName = { Sun: "Sun", Mon: "Mon", Tue: "Tue", Wed: "Wed", Thu: "Thu", Fri: "Fri", Sat: "Sat" }[jsName];
      const empWeek = week[emp.code] || {};
      const pick = empWeek[uiName];
      row.push(pick ? (pick.code || "") : "");
    }
    rows.push(row);
  });

  return rows;
}


// Map weekly selections (Mon..Sun) to the correct calendar dates (1..N) of a month
function buildMonthlyShiftMatrix(year, month1to12, employees) {
  // UI uses Monday-first headers: Mon..Sun
  const DAYS_UI = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

  // Convert JS getDay() (0=Sun..6=Sat) to our UI labels (Mon..Sun)
  function uiDayNameForDate(y, m1, d) {
    const js = new Date(y, m1 - 1, d).getDay(); // 0=Sun..6=Sat
    return DAYS_UI[(js + 6) % 7];               // Sun(0)->6('Sun'), Mon(1)->0('Mon'), ...
  }

  // Be tolerant if anything stored as full names ("Monday") or different case
  function getWeeklyPick(weeklyMap, dayKey) {
    if (!weeklyMap) return null;
    const variants = {
      Mon: ["Mon", "MON", "mon", "Monday"],
      Tue: ["Tue", "TUE", "tue", "Tuesday"],
      Wed: ["Wed", "WED", "wed", "Wednesday"],
      Thu: ["Thu", "THU", "thu", "Thursday"],
      Fri: ["Fri", "FRI", "fri", "Friday"],
      Sat: ["Sat", "SAT", "sat", "Saturday"],
      Sun: ["Sun", "SUN", "sun", "Sunday"],
    }[dayKey] || [dayKey];

    for (const k of variants) {
      if (weeklyMap[k]) return weeklyMap[k];
    }
    return null;
  }

  const daysInMonth = new Date(year, month1to12, 0).getDate();

  // Header row
  const header = ["Emp Code", "Employee Name"];
  for (let d = 1; d <= daysInMonth; d++) header.push(String(d));

  const rows = [header];

  // Stable order (optional)
  const emps = (employees || []).slice()
    .sort((a, b) => String(a.code || "").localeCompare(String(b.code || "")));

  emps.forEach(emp => {
    const weekly = emp.assignedShiftsByDay || {}; // { Mon: {code,...}, ... }
    const row = [emp.code || "", emp.name || ""];

    for (let d = 1; d <= daysInMonth; d++) {
      const dayName = uiDayNameForDate(year, month1to12, d); // "Mon".."Sun"
      const pick = getWeeklyPick(weekly, dayName);
      row.push(pick ? (pick.code || "") : "");
    }
    rows.push(row);
  });

  // ðŸ”Ž Debug (helps verify mapping once): prints the first 7 dates â†’ day names
  console.log(
    "Save mapping sample:",
    Array.from({ length: Math.min(7, daysInMonth) }, (_, i) => {
      const dd = i + 1;
      return `${dd}â†’${uiDayNameForDate(year, month1to12, dd)}`;
    }).join(", ")
  );

  return rows;
}

function refreshWeekDropdown(year, m1) {
  const weeks = getWeeksOfMonth(year, m1); // array of { index, days[7], label }

  const weekSel = document.getElementById("weekSelect") || document.getElementById("week-select");
  if (weekSel) {
    // remember what user had selected (if any)
    const prev = weekSel.value;

    // rebuild options
    weekSel.innerHTML = "";
    weeks.forEach(w => {
      const opt = document.createElement("option");
      opt.value = String(w.index);
      opt.textContent = w.label;
      weekSel.appendChild(opt);
    });

    // choose value: keep previous if it still exists, else default to "current week of this month"
    const today = new Date();
    const isThisMonth = (today.getFullYear() === year && (today.getMonth() + 1) === m1);
    const defaultIdx = isThisMonth ? (findWeekIndexForDate(weeks, today.getDate()) || 1) : 1;

    const validPrev = prev && weeks.some(w => String(w.index) === String(prev));
    weekSel.value = validPrev ? prev : String(defaultIdx);
  }

  return weeks; // always return array
}


function getDaysInMonth(year, month1to12) {
  return new Date(year, month1to12, 0).getDate();
}
function weekdayKeyFromDate(y, m1, d) {
  const map = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return map[new Date(y, m1 - 1, d).getDay()];
}
function monthLabel(year, month1to12) {
  return new Date(year, month1to12 - 1, 1)
    .toLocaleString("en-US", { month: "long", year: "numeric" }); // e.g., "August 2025"
}

function getUIYear() {
  const y = document.getElementById("yearSelect") || document.getElementById("year-select");
  return y ? parseInt(y.value, 10) : (new Date().getFullYear());
}
function getUIMonth() {
  const m = document.getElementById("monthSelect") || document.getElementById("month-select");
  return m ? parseInt(m.value, 10) : (new Date().getMonth() + 1);
}

// Lock only the Monday cell of a week once that week's Tuesday has passed (persistently).
function isMondayLockedPersistent(year, m1, weekDef) {
  if (!weekDef || !weekDef.days) return false;

  const today = new Date();
  // If viewing a past month => all Mondays locked; future month => unlocked
  const viewMonth = new Date(year, m1 - 1, 1);
  const todayMonth = new Date(today.getFullYear(), today.getMonth(), 1);

  if (todayMonth > viewMonth) return true;   // past month -> lock Mondays
  if (todayMonth < viewMonth) return false;  // future month -> don't lock yet

  // Same month/year: lock once TODAY >= this week's Tuesday
  const tue = weekDef.days.find(d => d.name === "Tue");
  if (!tue || !tue.date) return false; // Tuesday outside month (edge case)
  const tueDate = new Date(year, m1 - 1, tue.date);
  const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return todayDate >= tueDate;
}

// Compare viewed month to today
function monthRelationToToday(year, m1) {
  const today = new Date();
  const a = new Date(year, m1 - 1, 1);
  const b = new Date(today.getFullYear(), today.getMonth(), 1);
  if (a.getTime() < b.getTime()) return -1; // past month
  if (a.getTime() > b.getTime()) return 1;  // future month
  return 0; // same month
}

// // Current week index for month/year (or null if today not in that month)
// function getCurrentWeekIndexFor(year, m1) {
//   const today = new Date();
//   if (today.getFullYear() !== year || (today.getMonth() + 1) !== m1) return null;
//   const weeks = getWeeksOfMonth(year, m1);
//   const d = today.getDate();
//   for (const w of weeks) {
//     if (w.days.some(x => x.date === d)) return w.index;
//   }
//   return null;
// }

// Should the WHOLE week be locked?
// REPLACE your current isWholeWeekLocked with this safer version
// === WEEK LOCK: past months locked, future months unlocked,
// === current month: only weeks strictly BEFORE today's week are locked.
function isWholeWeekLocked(year, m1, weekDef) {
  if (!weekDef || !Array.isArray(weekDef.days)) return false;

  // Normalize inputs
  year = Number(year);
  m1 = Number(m1);

  const today = new Date();

  // Compare months without time-of-day noise
  const viewMonth = new Date(year, m1 - 1, 1);
  const todayMonth = new Date(today.getFullYear(), today.getMonth(), 1);

  // Future month â†’ never lock
  if (viewMonth > todayMonth) return false;
  // Past month â†’ lock all weeks
  if (viewMonth < todayMonth) return true;

  // Same month: compute indices without touching UI state
  const weeksThisMonth = getWeeksOfMonth(today.getFullYear(), today.getMonth() + 1);
  const currentIdx = findWeekIndexForDate(weeksThisMonth, today.getDate()) || 1;

  // Determine the shown week's index from the provided weekDef itself
  const shownIdx = Number(weekDef.index || 1);

  const locked = shownIdx < currentIdx;

  // Debug to verify what the function "thinks"
  console.log('[lock-check]', {
    year, m1, shownIdx, currentIdx, locked
  });

  return locked;
}

// Lock only Monday of the CURRENT week once that week's Tuesday has passed
function isCurrentWeekMondayLocked(year, m1, weekDef) {
  return false;
}

// Return the current week's index for a given month/year, or null if today isn't in that month.
function getCurrentWeekIndexFor(year, m1) {
  const today = new Date();
  if (today.getFullYear() !== year || (today.getMonth() + 1) !== m1) return null;
  const weeks = getWeeksOfMonth(year, m1);
  const d = today.getDate();
  for (const w of weeks) {
    if (w.days.some(x => x.date === d)) return w.index;
  }
  return null;
}

// Should this selected week be locked (non-editable)?
function isPreviousWeekLocked(year, m1, weekDef) {
  const today = new Date();
  // Only apply rule in the current month/year
  if (today.getFullYear() !== year || (today.getMonth() + 1) !== m1) return false;

  const curIdx = getCurrentWeekIndexFor(year, m1);
  if (curIdx == null) return false;

  // JS getDay(): Sun=0, Mon=1, Tue=2 ... Lock only from Tuesday onwards
  const isTueOrLater = today.getDay() >= 2;

  return isTueOrLater && weekDef && typeof weekDef.index === "number" && weekDef.index < curIdx;
}

// Lock a week permanently once its own Tuesday has passed.
// Also lock all weeks of any past month; unlock future months.
function isWeekLockedPersistent(year, m1, weekDef) {
  if (!weekDef || !weekDef.days) return false;

  const today = new Date();
  const viewMonth = new Date(year, m1 - 1, 1);

  // If viewing a past month â†’ everything locked; future month â†’ nothing locked
  if (today.getFullYear() > viewMonth.getFullYear() ||
    (today.getFullYear() === viewMonth.getFullYear() && (today.getMonth() > viewMonth.getMonth()))) {
    return true; // past month
  }
  if (today.getFullYear() < viewMonth.getFullYear() ||
    (today.getFullYear() === viewMonth.getFullYear() && (today.getMonth() < viewMonth.getMonth()))) {
    return false; // future month
  }

  // Same month/year: lock if TODAY >= this week-™s Tuesday
  const tue = weekDef.days.find(d => d.name === "Tue");
  if (!tue || !tue.date) return false; // if Tuesday is outside the month (edge case), don't lock

  const tueDate = new Date(year, m1 - 1, tue.date);
  const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return todayDate >= tueDate;
}

// Monday-first weeks covering the month; each week has 7 entries {name:'Mon', date: 1..n or null}
function getWeeksOfMonth(year, m1) {
  const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const first = new Date(year, m1 - 1, 1);
  const last = new Date(year, m1, 0);
  // start = Monday of the week containing the 1st
  const start = new Date(first);
  const offToMon = ((first.getDay() + 6) % 7); // 0=Mon .. 6=Sun distance from Monday
  start.setDate(first.getDate() - offToMon);

  const weeks = [];
  let cursor = new Date(start);
  let idx = 1;
  while (true) {
    const days = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(cursor);
      const inMonth = (d.getMonth() === first.getMonth());
      const name = NAMES[i];
      days.push({ name, date: inMonth ? d.getDate() : null, y: d.getFullYear(), m1: d.getMonth() + 1, d: d.getDate() });
      cursor.setDate(cursor.getDate() + 1);
    }
    // stop after we passed the last day and finished its week
    const hadInMonth = days.some(x => x.date !== null);
    if (!hadInMonth) break;
    const firstIn = days.find(x => x.date !== null);
    const lastIn = [...days].reverse().find(x => x.date !== null);
    const label = `Week ${idx} (${firstIn.m1 === lastIn.m1 ? firstIn.d : firstIn.m1 + "/" + firstIn.d}-${lastIn.m1 === firstIn.m1 ? lastIn.d : lastIn.m1 + "/" + lastIn.d})`;
    weeks.push({ index: idx, days, label });
    if (lastIn && lastIn.date === last.getDate()) break;
    idx++;
  }
  return weeks;
}

// Utility: get weekIndex for a specific calendar date using weeks[] from above
function findWeekIndexForDate(weeks, dateNum) {
  for (const w of weeks) if (w.days.some(x => x.date === dateNum)) return w.index;
  return null;
}

// Always return a valid weekDef for the given year/month
function ensureWeekDef(year, m1) {
  const weeks = refreshWeekDropdown(year, m1);   // always returns an array
  if (!weeks || !weeks.length) return null;

  const weekSel = document.getElementById("weekSelect") || document.getElementById("week-select");
  let idx = weeks[0].index; // default to first week

  if (weekSel && weekSel.value) {
    const n = parseInt(weekSel.value, 10);
    if (!Number.isNaN(n)) idx = n;
  }
  return weeks.find(w => w.index === idx) || weeks[0];
}

// Builds the login overlay once and returns the root el
// function ensureLoginGate() {
//   let el = document.getElementById('loginGate');
//   if (el) return el;
//   el = document.createElement('div');
//   el.id = 'loginGate';
//   el.style.cssText = 'position:fixed;inset:0;background:#f8fafc;display:flex;align-items:center;justify-content:center;z-index:9999;';
//   el.innerHTML = `
//   <div style="width:min(92vw,560px);background:#fff;border:1px solid #e5e7eb;border-radius:14px;padding:18px 20px;box-shadow:0 10px 30px rgba(0,0,0,.06);">
//     <div id="lg-icon" style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
//       <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
//         <circle cx="12" cy="12" r="10" fill="#eef2ff" stroke="#6366f1"/>
//         <path d="M12 7v6m0 4h.01" stroke="#6366f1" stroke-width="2" stroke-linecap="round"/>
//       </svg>
//       <div style="font:600 16px system-ui">Sign in to continue</div>
//     </div>
//     <div id="lg-body" style="color:#334155;font:400 14px/1.5 system-ui">
//       Please sign in with your Google account. A Google sign-in prompt will appear automatically.
//       <div style="margin-top:8px;color:#64748b;font-size:13px">If you don't see a prompt, your browser may be blocking third-party sign-in.</div>
//     </div>

//     <!-- ðŸ”¹ new: Google Sign-In button host -->
//     <div style="margin-top:14px; display:flex; justify-content:center;">
//       <div style="display:flex; align-items:center; gap:10px;">
//         <div id="lg-btn"></div>
//         <span style="font:600 14px system-ui, -apple-system, Segoe UI, Roboto, sans-serif;">
//           Sign in with Google
//         </span>
//       </div>
//     </div>
//   </div>`;
//   document.body.appendChild(el);
//   return el;
// }
// function showLoginGate()             { ensureLoginGate().style.display = 'flex'; }
// function hideLoginGate()             { const el=ensureLoginGate(); el.style.display='none'; }
// DROP-IN REPLACEMENT
// DROP-IN REPLACEMENT
// function setGateState(kind, email) {
//   // Ensure spinner CSS exists (used by both login + app loaders)
//   (function ensureSpinnerCSS(){
//     if (document.getElementById('spinner-css')) return;
//     const st = document.createElement('style');
//     st.id = 'spinner-css';
//     st.textContent = `
//       @keyframes spin { from { transform: rotate(0); } to { transform: rotate(360deg); } }
//       .spin { animation: spin .9s linear infinite; }
//     `;
//     document.head.appendChild(st);
//   })();

//   // Ensure the login gate exists
// //   const root = ensureLoginGate();
//   const icon = root.querySelector('#lg-icon');
//   const body = root.querySelector('#lg-body');

//   // Make sure we have a help region
//   let help = root.querySelector('#lg-help');
//   if (!help) {
//     help = document.createElement('div');
//     help.id = 'lg-help';
//     help.style.display = 'none';
//     help.style.marginTop = '14px';
//     help.style.borderTop = '1px dashed #e5e7eb';
//     help.style.paddingTop = '10px';
//     help.style.color = '#475569';
//     help.style.font = '400 13px system-ui';
//     (root.firstElementChild || root).appendChild(help);
//   }
//   help.style.display = 'none';

//   // ---- States ----
//   if (kind === 'prompt') {
//     icon.innerHTML = `
//       <svg width="28" height="28" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#eef2ff" stroke="#6366f1"/><path d="M12 7v6m0 4h.01" stroke="#6366f1" stroke-width="2" stroke-linecap="round"/></svg>
//       <div style="font:600 16px system-ui">Sign in to continue</div>`;
//     body.innerHTML = `Please sign in with your Google account. A Google sign-in prompt will appear automatically.
//       <div style="margin-top:8px;color:#64748b;font-size:13px">If you don't see a prompt, your browser may be blocking third-party sign-in.</div>`;

//   } else if (kind === 'loading') {
//     icon.innerHTML = `
//       <svg class="spin" width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
//         <circle cx="12" cy="12" r="9" fill="none" stroke="#94a3b8" stroke-width="3" opacity=".35"/>
//         <path d="M21 12a9 9 0 0 1-9 9" fill="none" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/>
//       </svg>
//       <div style="font:600 16px system-ui">Signing you in-¦</div>`;
//     body.textContent = `Please wait while we verify your account.`;

//   } else if (kind === 'unauth') {
//     icon.innerHTML = `
//       <svg width="28" height="28" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fee2e2" stroke="#ef4444"/><path d="M7 7l10 10M17 7L7 17" stroke="#ef4444" stroke-width="2" stroke-linecap="round"/></svg>
//       <div style="font:600 16px system-ui">Access not authorized</div>`;
//     body.innerHTML = `Your Google account ${email ? `<b>${email}</b>` : ''} is not authorized to use this app. Please ask the admin to add your email to the allowlist.`;

//   } else if (kind === 'blocked') {
//     icon.innerHTML = `
//       <svg width="28" height="28" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#fff7ed" stroke="#f97316"/><path d="M12 7v6m0 4h.01" stroke="#f97316" stroke-width="2" stroke-linecap="round"/></svg>
//       <div style="font:600 16px system-ui">Enable third-party sign-in</div>`;
//     body.textContent = `Your browser is blocking Google's sign-in prompt.`;
//     help.style.display = 'block';
//     help.innerHTML = `
//       <ol style="margin:0;padding-left:18px">
//         <li>Open <b>Chrome â†’ Settings â†’ Privacy & security â†’ Third-party cookies</b>.</li>
//         <li>Select <b>Allow third-party cookies</b>, or add an exception for <b>accounts.google.com</b>.</li>
//         <li>Reload this page.</li>
//       </ol>
//       <div style="margin-top:6px;color:#64748b">Safari/Firefox: enable cross-site tracking for Google sign-in.</div>`;
//   }

//   showLoginGate();
// }



// Helper function to escape HTML characters
function escapeHtml(text) {
  if (typeof text !== 'string') {
    return text;
  }
  var map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, function (m) {
    return map[m];
  });
}

function autoFillShifts() {
  showAlert('Auto-fill functionality will be implemented here.', 'success');
}

function resetForm() {
  document.getElementById('section-incharge-select').value = '';
  document.getElementById('section-info').value = '';
  document.getElementById('shift-grid-container').innerHTML = '';
  showAlert('Form reset successfully!', 'success');
}

async function saveShiftsToServer(payload) {
  showAppLoading('Saving shifts-¦');
  // Minimal local fallback for the key name:
  const AUTH_EMAIL_KEY = (window.AUTH_EMAIL_KEY || 'roster.authEmail');

  // 1) Ensure we have an ID token (reuse cached if needed)
  let tok = window.lastIdToken;
  if (!tok && typeof loadToken === 'function') {
    const cached = loadToken();
    if (cached && cached.idToken) {
      tok = cached.idToken;
      window.lastIdToken = tok;
      if (typeof scheduleTokenRefresh === 'function') {
        scheduleTokenRefresh(cached);
      }
    }
  }
  if (!tok) {
    if (typeof guardedPrompt === 'function') guardedPrompt();
    throw new Error('Error: Missing ID token');
  }

  // 2) Use your Cloudflare Worker endpoint (CORS-friendly)
  const url = APPS_SCRIPT_URL + '?action=saveShifts';

  // 3) Send JSON, omit cookies
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json'
    },
    credentials: 'omit',
    body: JSON.stringify({ id_token: tok, ...payload })
  });

  // 4) Robust JSON handling (Apps Script can return HTML on error)
  const raw = await res.text();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    console.error('Non-JSON response from server on save:', raw.slice(0, 500));
    throw new Error('Server did not return JSON');
  }

  // 5) Handle auth errors nicely
  if (!data.ok) {
    // Explicit unauthorized -> forget remembered email and show UI
    if (data.error === 'unauthorized' || /email not allowed/i.test(String(data.error || ''))) {
      try { localStorage.removeItem(AUTH_EMAIL_KEY); } catch { }
      if (typeof handleUnauthorized === 'function') {
        handleUnauthorized(data.email || null);
      } else if (typeof showAlert === 'function') {
        showAlert(`Access denied${data.email ? ' (' + data.email + ')' : ''}. Your Google account is not authorized for this app. Please ask the admin to add you to the allowlist.`, 'error');
      }
      throw new Error('unauthorized');
    }

    const msg = String(data.error || '').toLowerCase();
    if (msg.includes('unauthorized') || msg.includes('id token') || msg.includes('token')) {
      try { localStorage.removeItem(TOKEN_KEY); } catch { }
      window.lastIdToken = '';
      if (typeof guardedPrompt === 'function') guardedPrompt();
    }
    throw new Error(data.error || 'Save failed');
  }

  // success: { ok:true, spreadsheetId, sheet, ... }
  return data;
}


async function saveShifts() {
  try {
    const secSel = document.getElementById('sectionInchargeSelect') || document.getElementById('section-incharge-select');
    const ySel = document.getElementById('yearSelect') || document.getElementById('year-select');
    const mSel = document.getElementById('monthSelect') || document.getElementById('month-select');

    const sectionCode = secSel && secSel.value ? secSel.value.trim() : '';
    const year = ySel ? parseInt(ySel.value, 10) : (new Date()).getFullYear();
    const m1 = mSel ? parseInt(mSel.value, 10) : (new Date()).getMonth() + 1;

    const ymKey = year + '-' + String(m1).padStart(2, '0');
    const weeks =
      ((window.roster || {})[sectionCode] || {})[ymKey]?.weeks || {};

    // Build payload exactly as the backend expects
    const payload = {
      sectionCode,
      year,
      month: m1,
      roster: { weeks }
    };

    const res = await saveShiftsToServer(payload);  // your existing function
    // show success UI if you have it
    console.log('Saved:', res);
  } catch (err) {
    console.error('Save failed:', err);
    alert('Save failed: ' + (err && err.message ? err.message : err));
  }
}

// Remove this old placeholder function - it's being overridden above

// DEDUP 2025-09-16: replace old showAlert with a safe, page-agnostic version
(function () {
  // Optional: reuse a single floating host if needed
  let _toastHost = null;
  function getToastHost() {
    if (_toastHost && document.body.contains(_toastHost)) return _toastHost;
    const host = document.createElement("div");
    host.id = "toastHost";
    host.style.position = "fixed";
    host.style.top = "16px";
    host.style.right = "16px";
    host.style.zIndex = "10000";
    host.style.display = "grid";
    host.style.gap = "8px";
    document.body.appendChild(host);
    _toastHost = host;
    return host;
  }

  function getAlertHost() {
    // Prefer an inner card on the current page
    return (
      document.getElementById("alertHost") ||
      document.querySelector(".page-section .card .inner") ||
      document.querySelector(".page-admin   .card .inner") ||
      document.querySelector(".page-login   .card .inner") ||
      document.querySelector(".container") ||
      null
    );
  }

  // type: "ok" | "error" | "success" | any
  // FLEXIBLE: Accepts parameters in either order to handle legacy code
  window.showAlert = function showAlert(arg1, arg2, timeoutMs = 4000) {
    try {
      // Detect parameter order: if arg2 is "error" or "success", parameters are reversed
      let type, message;
      if (arg2 === "error" || arg2 === "success" || arg2 === "ok") {
        // Legacy order: showAlert(message, type)
        message = arg1;
        type = arg2;
        console.warn("[showAlert] Legacy parameter order detected. Use showAlert(type, message) instead.");
      } else {
        // Correct order: showAlert(type, message)
        type = arg1;
        message = arg2;
      }

      // Normalize type
      if (type === "success") type = "ok";

      const host = getAlertHost();
      const banner = document.createElement("div");
      banner.setAttribute("role", "alert");
      banner.className = "notice" + (type === "error" ? " err" : type === "ok" ? " ok" : "");
      banner.style.margin = "8px 0";
      banner.style.maxWidth = "920px";
      banner.textContent = String(message ?? "");

      if (host) {
        // Insert at top of the host
        if (host.firstChild) {
          host.insertBefore(banner, host.firstChild);
        } else {
          host.appendChild(banner);
        }
      } else {
        // Fallback: floating toasts in the corner
        getToastHost().appendChild(banner);
      }

      if (timeoutMs) {
        setTimeout(() => {
          banner.remove();
        }, timeoutMs);
      }
    } catch (err) {
      // Final guard: never let alerts crash the page
      console.error("[showAlert] failed:", err, { arg1, arg2 });
    }
  };
})();


// Minimal "unauthorized" icon/banner (no overlay screen)
function showUnauthorizedIcon(email) {
  const id = 'unauth-banner';
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.style.cssText =
      'position:fixed;top:16px;right:16px;z-index:9999;background:#fff;border:1px solid #fecaca;' +
      'box-shadow:0 2px 8px rgba(0,0,0,.06);border-radius:12px;padding:12px 14px;display:flex;align-items:center;gap:10px;';
    el.innerHTML = `
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="#fee2e2" stroke="#ef4444" />
        <path d="M7 7l10 10M17 7L7 17" stroke="#ef4444" stroke-width="2" stroke-linecap="round"/>
      </svg>
      <div style="font:500 14px/1.35 system-ui, -apple-system, Segoe UI, Roboto, sans-serif">
        <div>Access not authorized</div>
        <div style="font:400 13px/1.35 system-ui, -apple-system, Segoe UI, Roboto, sans-serif;color:#475569">
          ${email ? `Signed in as <b>${email}</b>. Ask the admin to allow this email.` : `Ask the admin to allow your email.`}
        </div>
      </div>`;
    document.body.appendChild(el);
  } else {
    el.querySelector('div div:nth-child(2)').innerHTML =
      email ? `Signed in as <b>${email}</b>. Ask the admin to allow this email.` : `Ask the admin to allow your email.`;
    el.style.display = 'flex';
  }
}

// Show instructions only when third-party sign-in is blocked (no generic overlay)
function showThirdPartyInstructions() {
  const id = 'thirdparty-help';
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.style.cssText =
      'position:fixed;inset:0;background:rgba(15,23,42,.4);display:flex;align-items:center;justify-content:center;z-index:9998;';
    el.innerHTML = `
      <div style="max-width:560px;background:#fff;border-radius:12px;border:1px solid #e5e7eb;padding:16px 18px">
        <h2 style="margin:0 0 8px;font:600 18px system-ui">Enable third-party sign-in</h2>
        <ol style="margin:8px 0 0;padding-left:18px;color:#334155;font:400 14px system-ui">
          <li>Open <b>Chrome Settings â†’ Privacy & security â†’ Third-party cookies</b>.</li>
          <li>Select <b>Allow third-party cookies</b>, or add an exception for <b>accounts.google.com</b>.</li>
          <li>Reload this page.</li>
        </ol>
        <div style="margin-top:12px;color:#64748b;font:400 12px system-ui">
          Tip: In Safari/Firefox, enable cross-site tracking for Google sign-in and reload.
        </div>
      </div>`;
    document.body.appendChild(el);
  } else {
    el.style.display = 'flex';
  }
}

// Call this when Apps Script returns { ok:false, error:'unauthorized', email:'...' }
function handleUnauthorized(email) {
  const who = email ? ` (${email})` : "";
  // top red banner you already use
  if (typeof showAlert === "function") {
    showAlert(
      `Access denied${who}. Your Google account is not authorized for this app. Please ask the admin to add your email to the allowlist.`,
      "error"
    );
  } else {
    console.error("Not authorized" + who);
  }

  // If you have an auth overlay, repurpose it to be explicit
  const ov = document.getElementById("authOverlay");
  if (ov) {
    ov.style.display = "flex";
    // Try to customize typical sub-elements if they exist
    const title = ov.querySelector(".overlay-title");
    if (title) title.textContent = "Access not authorized";
    const body = ov.querySelector(".overlay-body");
    if (body) {
      body.innerHTML = `
                <p>Your Google account <b>${email || "unknown"}</b> isn-™t authorized to use this app.</p>
                <p>Please contact the administrator to add your email to the allowlist.</p>
              `;
    } else {
      // Fallback minimal content
      ov.innerHTML = `
                <div style="max-width:560px;background:#fff;border-radius:10px;padding:16px;border:1px solid #e5e7eb">
                  <h2 style="margin:0 0 8px">Access not authorized</h2>
                  <p>Your Google account <b>${email || "unknown"}</b> isn-™t authorized to use this app.</p>
                  <p>Please contact the administrator to add your email to the allowlist.</p>
                </div>`;
    }
  }
}

// Decode a JWT payload safely  
function decodeJwtPayload(jwt) {
  try {
    const b64 = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64));
  } catch { return {}; }
}

const TOKEN_KEY = 'gis.idToken.v1';

// Persist token locally
function saveToken(idToken) {
  const p = decodeJwtPayload(idToken);
  const rec = {
    idToken,
    email: p.email || '',
    aud: p.aud || '',
    exp: Number(p.exp || 0) * 1000,   // ms epoch
    iat: Number(p.iat || 0) * 1000
  };
  localStorage.setItem(TOKEN_KEY, JSON.stringify(rec));
  return rec;
}

// Load token from localStorage
function loadToken() {
  try {
    const rec = JSON.parse(localStorage.getItem(TOKEN_KEY) || '{}');
    if (!rec.idToken || !rec.exp) return null;
    return rec;
  } catch { return null; }
}

// Is token still valid? (with small skew)
function isTokenUsable(rec, skewMs = 120000) {
  return !!(rec && Date.now() + skewMs < rec.exp);
}

// Refresh scheduler: re-prompt ~5 minutes before expiry
let _refreshTimer;
function scheduleTokenRefresh(rec) {
  clearTimeout(_refreshTimer);
  if (!rec?.exp) return;
  const fiveMin = 5 * 60 * 1000;
  const delay = Math.max(rec.exp - Date.now() - fiveMin, 0);
  _refreshTimer = setTimeout(() => {
    // No automatic chooser; just show the login page again
    //   if (typeof setGateState === 'function') setGateState('prompt');
  }, delay);
}
function loadGIS() {
  return new Promise((resolve, reject) => {
    if (window.google && google.accounts && (google.accounts.id || google.accounts.oauth2)) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Google Identity Services'));
    document.head.appendChild(s);
  });
}

async function initIdentity() {
  // Always show the login gate first
  //   setGateState('prompt');

  // Ensure GIS is loaded (prevents "google is not defined")
  async function loadGIS() {
    return new Promise((resolve, reject) => {
      if (window.google?.accounts) return resolve();
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.defer = true;
      s.onload = () => resolve(); s.onerror = () => reject(new Error('Failed to load GIS'));
      document.head.appendChild(s);
    });
  }
  await loadGIS();

  // CHANGED: make sure Google doesn't auto-pick a user from previous sessions
  try { google.accounts.id.disableAutoSelect(); } catch { }

  const AUTH_EMAIL_KEY = (window.AUTH_EMAIL_KEY || 'roster.authEmail');

  // Remember the last authorized email â†’ silent thereafter
  const rememberedEmail = (() => { try { return localStorage.getItem(AUTH_EMAIL_KEY) || ''; } catch { return ''; } })();

  // Wrap your onIdToken so we ALWAYS capture token and then decide access
  const prevOnIdToken = (typeof window.onIdToken === 'function') ? window.onIdToken : null;

  async function handleTokenAndGate(idToken) {
    //   setGateState('loading');
    window.lastIdToken = idToken;

    // QUICK AUTH CHECK: ask backend if this email is allowlisted
    let authProbe;
    try {
      authProbe = await fetchMastersFromServer(); // uses ?action=masters&id_token=...
    } catch (e) {
      // If request failed due to lack of ID token or similar, show "blocked" instructions
      const msg = String(e && e.message || '').toLowerCase();
      //   if (msg.includes('id token')) { setGateState('blocked'); return; }
      // For other transient errors, keep the gate visible and log
      console.warn('Auth probe failed:', e);
      return;
    }

    // Unauthorized â†’ keep gate up with clear message
    if (authProbe && authProbe.ok === false &&
      (authProbe.error === 'unauthorized' || /email not allowed/i.test(String(authProbe.error || '')))) {
      try { localStorage.removeItem(AUTH_EMAIL_KEY); } catch { }
      //   setGateState('unauth', authProbe.email || '');
      return;
    }

    // Authorized â†’ remember email and start the real app
    if (authProbe && authProbe.ok) {
      try {
        const email = authProbe.email || (function parseEmailFromJWT(t) {
          try { const p = JSON.parse(atob(String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return (p.email || '').toLowerCase(); }
          catch { return ''; }
        })(idToken);
        if (email) localStorage.setItem(AUTH_EMAIL_KEY, email);
      } catch { }
      //   setGateState('loading');               // login card text
      showAppLoading('Loading data-¦');       // APP overlay on
      if (typeof hideLoginGate === 'function') hideLoginGate();

      await startAppAfterIdentity();
      showAppLoading('Loading data-¦');
      hideLoginGate();
      // Continue with your normal app startup
      if (!window.__appStarted) {
        window.__appStarted = true;
        // Your existing function will fetch masters again and render - that-™s fine.
        showAppLoading('Loading data-¦');
        startAppAfterIdentity().catch(err => console.error('startAppAfterIdentity failed:', err));
        hideAppLoading(true);
      }
    }
  }

  window.onIdToken = function wrapped(resp) {
    try {
      const idt = resp && (resp.credential || resp.id_token);
      if (idt) { handleTokenAndGate(idt); }
    } catch (e) { console.warn('ID token capture failed', e); }
    if (prevOnIdToken) { try { prevOnIdToken(resp); } catch (e) { } }
  };

  // Initialize GIS ID
  google.accounts.id.initialize({
    client_id: WEB_CLIENT_ID,
    callback: window.onIdToken,
    auto_select: false,                   // CHANGED: was !!rememberedEmail (turn off auto sign-in)
    // login_hint: rememberedEmail || undefined,   // (optional) remove hint to avoid implicit selection
    use_fedcm_for_prompt: true
  });

  // Render a Google Sign-In button inside the login gate
  try {
    const host = document.getElementById('lg-btn');
    if (host && google.accounts.id.renderButton) {
      google.accounts.id.renderButton(host, {
        type: 'icon',          // icon-only -> always generic (no name/email)
        theme: 'filled_blue',
        size: 'large',
        shape: 'pill'
      });
    }
  } catch (e) {
    console.warn('renderButton failed:', e);
  }

  // DISABLED: automatic prompt - since you now have a button, we do not auto-open the chooser
  // try {
  //   google.accounts.id.prompt((notification) => {
  //     if (notification.isNotDisplayed && notification.isNotDisplayed()) {
  //       const r = notification.getNotDisplayedReason && notification.getNotDisplayedReason();
  //       if (r === 'third_party_cookies_blocked' || r === 'browser_not_supported' || r === 'unknown_reason') {
  //         setGateState('blocked');
  //       }
  //     }
  //     if (notification.isDismissed && notification.isDismissed()) {
  //       if (!rememberedEmail) setGateState('blocked');
  //     }
  //   });
  // } catch(e) { console.warn('ID prompt failed', e); }

  // OAuth token (for Drive/Sheets export) - keep client init if you need it later
  const scopes = (typeof OAUTH_SCOPES === 'string'
    ? OAUTH_SCOPES
    : 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets.readonly');

  window.tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: WEB_CLIENT_ID,
    scope: scopes,
    callback: (tokenResponse) => { if (typeof onAccessToken === 'function') onAccessToken(tokenResponse); }
  });

  // DISABLED: do NOT request an access token automatically (prevents big OAuth popup)
  // If you need it, call window.tokenClient.requestAccessToken(...) later from a user action.
  // try {
  //   const req = rememberedEmail ? { prompt: '', hint: rememberedEmail } : { prompt: '' };
  //   window.tokenClient.requestAccessToken(req);
  // } catch {
  //   try { window.tokenClient.requestAccessToken({ prompt: 'consent' }); } catch(e2) { console.warn('OAuth consent failed', e2); }
  // }
}








// Try to prompt for an ID token (One Tap / FedCM). If it can-™t show, display overlay and auto-retry.
function tryAuthPrompt() { /* disabled: button-only sign-in */ }

// Wait for the GIS script to be present before we touch it
function waitForGIS(maxMs = 8000) {
  const t0 = Date.now();
  return new Promise((res, rej) => (function tick() {
    if (window.google?.accounts?.id) return res();
    if (Date.now() - t0 > maxMs) return rej(new Error('GIS not loaded'));
    setTimeout(tick, 50);
  })());
}

// Wrap your existing onIdToken so we ALWAYS capture the ID token
// (function () {
//   const TOKEN_KEY_SAFE = (window.TOKEN_KEY || 'roster.idToken');
//   const prev = (typeof window.onIdToken === 'function') ? window.onIdToken : null;

//   window.onIdToken = function onIdTokenWrapped(resp) {
//     try {
//       const idt = resp && (resp.credential || resp.id_token);
//       if (idt) {
//         window.lastIdToken = idt;
//         setGateState('loading');
//         try { localStorage.setItem(TOKEN_KEY_SAFE, JSON.stringify({ idToken: idt, ts: Date.now() })); } catch {}
//       }
//     } catch (e) { console.warn('Failed to store ID token', e); }
//     if (prev) try { prev(resp); } catch (e) { console.warn('prev onIdToken error', e); }
//   };
// })();


function guardedPrompt() { /* disabled: button-only sign-in */ }

function parseJwtEmail(idToken) {
  try {
    const b = idToken.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(b)).email || '').toLowerCase();
  } catch { return ''; }
}

function handleUnauthorized_() {
  const badEmail = parseJwtEmail(lastIdToken || '');
  alert(`This Google account is not authorized: ${badEmail || 'unknown'}.\nPlease sign in with an allowed email.`);
  google.accounts.id.disableAutoSelect();
  if (badEmail) {
    google.accounts.id.revoke(badEmail, () => google.accounts.id.prompt());
  } else {
    google.accounts.id.prompt();
  }
  throw new Error('Unauthorized email');
}

// Overlay helpers
let _authRetryTimer = null;
function hideAuthOverlay() { const o = document.getElementById('authOverlay'); if (o) o.style.display = 'none'; }
function showAuthOverlay() { const o = document.getElementById('authOverlay'); if (o) o.style.display = 'flex'; }
function scheduleAuthRetry() { /* disabled: button-only sign-in */ }

// ID token â†’ get email (for optional diagnostics)
//     function parseJwtEmail(idToken) {
//       try {
//         const b = idToken.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
//         return (JSON.parse(atob(b)).email || '').toLowerCase();
// } catch { return ''; }
//     }
async function fetchMastersFromServer() {
  // ensure we have a token (reuse cache if needed)
  let tok = window.lastIdToken;
  if (!tok && typeof loadToken === 'function') {
    const cached = loadToken();
    if (cached?.idToken) {
      tok = cached.idToken;
      window.lastIdToken = tok;
      scheduleTokenRefresh?.(cached);
    }
  }
  // if (!tok) {
  //   // No automatic chooser; show the login gate with your button
  //   if (typeof setGateState === 'function') setGateState('prompt');
  //   throw new Error('Missing ID token before masters fetch');
  // }

  const url = APPS_SCRIPT_URL + '?action=masters&id_token=' + encodeURIComponent(tok);
  const res = await fetch(url, {
    method: 'GET',
    headers: { 'Accept': 'application/json' },
    credentials: 'omit'
  });

  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    console.error('[masters] Non-JSON response from server:', text.slice(0, 500));
    throw new Error('Server did not return JSON');
  }

  if (!data.ok) {
    console.error('[masters] Server error:', data);
    const msg = String(data.error || '').toLowerCase();

    // --- Let the caller handle NOT-ALLOWLISTED users (no token wipe, no prompt here)
    if (msg === 'unauthorized' || /email not allowed/.test(msg)) {
      return data; // { ok:false, error:'unauthorized', email: '...' }
    }

    // --- Token problems: clear and re-prompt (keep your existing behavior)
    if (msg.includes('id token') || msg.includes('audience') || msg.includes('token')) {
      try { localStorage.removeItem(TOKEN_KEY); } catch { }
      window.lastIdToken = '';
      guardedPrompt?.();
    }

    throw new Error(data.error || 'masters failed');
  }

  console.log('[masters] loaded:',
    'employees=', (data.employees || []).length,
    'sections=', (data.sections || []).length,
    'shifts=', (data.shifts || []).length,
    'stores=', (data.stores || []).length
  );
  return data;
}

// function showAppLoading(text) {
//   // spinner CSS already injected by setGateState('...') - keep safe:
//   if (!document.getElementById('spinner-css')) {
//     const st = document.createElement('style');
//     st.id = 'spinner-css';
//     st.textContent = `
//       @keyframes spin { from { transform: rotate(0); } to { transform: rotate(360deg); } }
//       .spin { animation: spin .9s linear infinite; }
//     `;
//     document.head.appendChild(st);
//   }

//   let el = document.getElementById('appLoading');
//   if (!el) {
//     el = document.createElement('div');
//     el.id = 'appLoading';
//     el.style.cssText = 'position:fixed;inset:0;background:rgba(248,250,252,.6);backdrop-filter:saturate(180%) blur(2px);display:flex;align-items:center;justify-content:center;z-index:9998;';
//     el.innerHTML = `
//       <div style="display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px;box-shadow:0 6px 20px rgba(0,0,0,.08)">
//         <svg class="spin" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
//           <circle cx="12" cy="12" r="9" fill="none" stroke="#94a3b8" stroke-width="3" opacity=".35"/>
//           <path d="M21 12a9 9 0 0 1-9 9" fill="none" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/>
//         </svg>
//         <div id="appLoadingText" style="font:500 14px system-ui;color:#0f172a">Loading-¦</div>
//       </div>`;
//     document.body.appendChild(el);
//   }
//   const label = el.querySelector('#appLoadingText');
//   if (label) label.textContent = text || 'Loading-¦';
//   el.style.display = 'flex';
// }
function hideAppLoading() {
  const el = document.getElementById('appLoading');
  if (el) el.style.setProperty('display', 'none', 'important'); // force-hide
}

// function showAppLoading(text) {
//   // Ensure spinner keyframes exist
//   if (!document.getElementById('spinner-css')) {
//     const st = document.createElement('style');
//     st.id = 'spinner-css';
//     st.textContent = `
//       @keyframes spin { from { transform: rotate(0); } to { transform: rotate(360deg); } }
//       .spin { animation: spin .9s linear infinite; transform-origin: 12px 12px; }
//     `;
//     document.head.appendChild(st);
//   }

//   let el = document.getElementById('appLoading');
//   if (!el) {
//     el = document.createElement('div');
//     el.id = 'appLoading';
//     // z-index: max, above any stacking context; fixed to whole viewport
//     el.style.cssText = [
//       'position:fixed','inset:0',
//       'background:rgba(248,250,252,.6)',
//       'backdrop-filter:saturate(180%) blur(2px)',
//       'display:flex','align-items:center','justify-content:center',
//       'z-index:2147483647'  // â¬…ï¸ higher than anything
//     ].join(';');
//     el.innerHTML = `
//       <div style="display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px;box-shadow:0 6px 20px rgba(0,0,0,.08)">
//         <svg class="spin" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
//           <circle cx="12" cy="12" r="9" fill="none" stroke="#94a3b8" stroke-width="3" opacity=".35"/>
//           <path d="M21 12a9 9 0 0 1-9 9" fill="none" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/>
//         </svg>
//         <div id="appLoadingText" style="font:500 14px system-ui;color:#0f172a">Loading-¦</div>
//       </div>`;
//     document.body.appendChild(el);
//   }
//   const label = el.querySelector('#appLoadingText');
//   if (label) label.textContent = text || 'Loading-¦';
//   el.style.display = 'flex';
// }

// async function startAppAfterIdentity() { 
//   const AUTH_EMAIL_KEY = (window.AUTH_EMAIL_KEY || 'roster.authEmail');

//   // 1) Try memory first, then cached token
//   if (!window.lastIdToken) {
//     const cached = (typeof loadToken === 'function') ? loadToken() : null;
//     if (cached && cached.idToken) {
//       window.lastIdToken = cached.idToken;
//       if (typeof scheduleTokenRefresh === 'function') scheduleTokenRefresh(cached);
//     }
//   }
//   if (!window.lastIdToken) {
//     throw new Error('Error: Missing ID token');
//   }

//   try {
//     // show app overlay immediately on entry
//     showAppLoading('Loading data-¦');

//     // 2) Pull master data from backend
//     const raw = await fetchMastersFromServer();

//     // Unauthorized â†’ keep login gate, stop
//     if (raw && raw.ok === false && (raw.error === 'unauthorized' || /email not allowed/i.test(String(raw.error || '')))) {
//       try { localStorage.removeItem(AUTH_EMAIL_KEY); } catch {}
//       if (typeof handleUnauthorized === 'function') handleUnauthorized(raw.email || null);
//     //   if (typeof setGateState === 'function') setGateState('unauth', raw.email || '');
//       return; // finally{} will still run and hide the spinner
//     }

//     // Remember authorized email (fallback to parsing ID token)
//     try {
//       function emailFromIdToken(id) {
//         try {
//           const b = String(id).split('.')[1];
//           const json = atob(b.replace(/-/g, '+').replace(/_/g, '/'));
//           const p = JSON.parse(json);
//           return String(p && p.email || '').toLowerCase();
//         } catch { return ''; }
//       }
//       if (raw && raw.ok) {
//         const em = raw.email || emailFromIdToken(window.lastIdToken);
//         if (em) localStorage.setItem(AUTH_EMAIL_KEY, String(em));
//       }
//     } catch {}

//     // 3) Normalize ONCE and build indices
//     const masters = normalizeMasters(raw);

//     // 4) Single source of truth
//     window.masterData = {
//       employees: masters.employees,
//       sections: masters.sections,
//       shifts: masters.shifts,
//       stores: masters.stores,
//       employeesBySection: masters.employeesBySection,
//       shiftsBySection: masters.shiftsBySection
//     };

//     // Compatibility aliases
//     window.MASTERS          = masters;
//     window.employeesMaster  = masters.employees;
//     window.sectionsMaster   = masters.sections;
//     window.shiftsMaster     = masters.shifts;
//     window.storesMaster     = masters.stores;

//     // 5) Paint the UI
//     if (typeof populateDropdowns === 'function') {
//       populateDropdowns();
//     }

//     // 6) Auto-load current selection
//     const secSel = document.getElementById('sectionInchargeSelect') || document.getElementById('section-incharge-select');
//     const ySel   = document.getElementById('yearSelect') || document.getElementById('year-select');
//     const mSel   = document.getElementById('monthSelect') || document.getElementById('month-select');

//     const year = ySel ? parseInt(ySel.value, 10) : (new Date().getFullYear());
//     const m1   = mSel ? parseInt(mSel.value, 10) : (new Date().getMonth() + 1);
//     const currentWeek = ensureWeekDef(year, m1);

// if (secSel && secSel.value) {
//   await loadSectionData(secSel.value.trim(), currentWeek, year, m1);
// }

// hideAppLoading();                                   // you already have this
// if (typeof hideLoginGate === 'function') hideLoginGate();  // ðŸ‘ˆ add this
// if (typeof hideAuthOverlay === 'function') hideAuthOverlay();

//   } catch (err) {
//     console.error('startAppAfterIdentity error:', err);

//     // Optional fallback: sample data
//     try {
//       if (typeof loadSampleData === 'function') {
//         await loadSampleData();
//         if (typeof populateDropdowns === 'function') populateDropdowns();

//         const secSel = document.getElementById('sectionInchargeSelect') || document.getElementById('section-incharge-select');
//         const ySel   = document.getElementById('yearSelect') || document.getElementById('year-select');
//         const mSel   = document.getElementById('monthSelect') || document.getElementById('month-select');

//         const year = ySel ? parseInt(ySel.value, 10) : (new Date().getFullYear());
//         const m1   = mSel ? parseInt(mSel.value, 10) : (new Date().getMonth() + 1);
//         const currentWeek = ensureWeekDef(year, m1);
//         if (secSel && secSel.value) await loadSectionData(secSel.value.trim(), currentWeek, year, m1);
//       }
//     } catch (e2) {
//       console.error('Sample fallback failed:', e2);
//     }

//     // Show instructions if sign-in blocked
//     const msg = String(err && err.message || '').toLowerCase();
//     // if (typeof setGateState === 'function' && (msg.includes('id token') || msg.includes('missing id token'))) {
//     //   setGateState('blocked');
//     // }
//   } finally {
//     // â† always hide the spinner, even if we returned early
//         hideAppLoading(true);
//   }
// }




function normalizeMasters(raw) {
  const out = { employees: [], sections: [], shifts: [], stores: [] };

  const trimRow = (r) => {
    const o = { ...r };
    for (const k in o) if (typeof o[k] === 'string') o[k] = o[k].trim();
    return o;
  };
  const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toUpperCase();

  // Employees
  out.employees = (raw.employees || []).map((r) => {
    const o = trimRow(r);

    // existing header normalizations
    if (o['Section_Code'] === undefined && o['Section Code'] !== undefined) {
      o['Section_Code'] = o['Section Code'];
    }
    if (o['Employee Name'] === undefined && o['Employee_Name'] !== undefined) {
      o['Employee Name'] = o['Employee_Name'];
    }
    if (o['Code'] === undefined && o['Employee_Code'] !== undefined) {
      o['Code'] = o['Employee_Code'];
    }

    // ðŸ”¹ NEW: parse Last Working Date -> lastWorkingTS
    const lwdRaw =
      o['Last Working Date'] ??
      o['Last_Working_Date'] ??
      o['LWD'] ??
      o['Last Day'] ??
      o['Exit Date'] ??
      o['Relieving Date'] ??
      '';
    o.lastWorkingTS = parseDateToTS(lwdRaw) || 0;
    o.lastWorkingRaw = lwdRaw || '';

    return o;
  });

  // Sections / Shifts / Stores (just trim)
  out.sections = (raw.sections || []).map(trimRow);
  out.shifts = (raw.shifts || []).map(trimRow);
  out.stores = (raw.stores || []).map(trimRow);

  // Pre-index employees by Section_Code
  out.employeesBySection = out.employees.reduce((m, e) => {
    const sc = norm(e['Section_Code'] ?? e['sectionCode'] ?? e['Section Code']);
    if (!sc) return m;
    (m[sc] ||= []).push(e);
    return m;
  }, {});

  // Pre-index shifts by Section_Code (helps later too)
  out.shiftsBySection = out.shifts.reduce((m, s) => {
    const sc = norm(s['Section_Code'] ?? s['sectionCode'] ?? s['Section Code']);
    if (!sc) return m;
    (m[sc] ||= []).push(s);
    return m;
  }, {});

  return out;
}

// === Ref-counted app loader (drop-in) ===
(function () {
  let count = 0;  // number of active "show" calls

  function ensureSpinnerCSS() {
    if (document.getElementById('spinner-css')) return;
    const st = document.createElement('style');
    st.id = 'spinner-css';
    st.textContent = `
      @keyframes spin { from { transform: rotate(0); } to { transform: rotate(360deg); } }
      .spin { animation: spin .9s linear infinite; transform-origin: 12px 12px; }
    `;
    document.head.appendChild(st);
  }

  function ensureOverlay() {
    // Remove any accidental duplicates (defensive)
    const all = Array.from(document.querySelectorAll('#appLoading'));
    for (let i = 1; i < all.length; i++) all[i].remove();

    let el = document.getElementById('appLoading');
    if (!el) {
      el = document.createElement('div');
      el.id = 'appLoading';
      el.style.cssText = [
        'position:fixed', 'inset:0',
        'background:rgba(248,250,252,.6)',
        'backdrop-filter:saturate(180%) blur(2px)',
        'display:none', 'align-items:center', 'justify-content:center',
        'z-index:2147483647'
      ].join(';');
      el.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:12px 14px;box-shadow:0 6px 20px rgba(0,0,0,.08)">
          <svg class="spin" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" fill="none" stroke="#94a3b8" stroke-width="3" opacity=".35"/>
            <path d="M21 12a9 9 0 0 1-9 9" fill="none" stroke="#2563eb" stroke-width="3" stroke-linecap="round"/>
          </svg>
          <div id="appLoadingText" style="font:500 14px system-ui;color:#0f172a">Loading-¦</div>
        </div>`;
      document.body.appendChild(el);
    }
    return el;
  }

  window.showAppLoading = function (text) {
    ensureSpinnerCSS();
    const el = ensureOverlay();
    // If this is the first show, actually display the overlay
    count++;
    const label = el.querySelector('#appLoadingText');
    if (label) label.textContent = text || 'Loading-¦';
    el.style.setProperty('display', 'flex', 'important');
    // (Optional debug) console.debug('[loader] show â†’', count, new Error().stack.split('\n').slice(2,5).join('\n'));
  };

  // hideAppLoading(force=false): when force=true, zero the counter and hide no matter what
  window.hideAppLoading = function (force = false) {
    const el = document.getElementById('appLoading');
    if (!el) return;
    count = force ? 0 : Math.max(0, count - 1);
    if (count === 0) {
      el.style.setProperty('display', 'none', 'important');
    }
    // (Optional debug) console.debug('[loader] hide â†’', count);
  };

  // Handy console probe: _loader()
  window._loader = () => ({
    count,
    appLoading: document.getElementById('appLoading')?.style.display || '(missing)',
    gate: document.getElementById('loginGate')?.style.display || '(missing)'
  });
})();

// function applySavedMonthToStore(saved, sectionCode, year, m1, weekDef, sectionShifts) {
//   if (!saved || !saved.roster) return;

//   // ensure month/week stores
//   const ymKey = `${year}-${String(m1).padStart(2,'0')}`;
//   window.roster = window.roster || {};
//   window.roster[sectionCode] = window.roster[sectionCode] || {};
//   window.roster[sectionCode][ymKey] = window.roster[sectionCode][ymKey] || { weeks: {}, empNames: {} };
//   const monthStore = window.roster[sectionCode][ymKey];
//   const weekIndex = Number(weekDef && weekDef.index || 1);
//   monthStore.weeks[weekIndex] = monthStore.weeks[weekIndex] || {};
//   const weekStore = monthStore.weeks[weekIndex];

//   // keep names
//   Object.keys(saved.empNames || {}).forEach(empCode => {
//     monthStore.empNames[empCode] = monthStore.empNames[empCode] || saved.empNames[empCode];
//   });

//   // quick index shifts by code for details (name/from/to)
//   const shiftByCode = {};
//   (sectionShifts || []).forEach(s => {
//     const code = s["Shift_Code"] || s.shiftCode || s.code || "";
//     if (!code) return;
//     shiftByCode[code] = {
//       name: s["Shift_Name"] || s.shiftName || s.name || "",
//       fromTime: s["From_Time"] || s.fromTime || "",
//       toTime: s["To_Time"] || s.toTime || ""
//     };
//   });

//   // map of date -> dayName for the current week
//   const dateToDayName = {};
//   (weekDef.days || []).forEach(d => { if (d && d.date) dateToDayName[d.date] = d.name; });

//   // write values for only this week-™s dates
//   Object.keys(saved.roster).forEach(empCode => {
//     const perEmpDays = saved.roster[empCode] || {};
//     weekStore[empCode] = weekStore[empCode] || {};
//     Object.keys(perEmpDays).forEach(dayNumStr => {
//       const dayNum = Number(dayNumStr);
//       const dayName = dateToDayName[dayNum];
//       if (!dayName) return; // skip days not in the current week
//       const code = String(perEmpDays[dayNum] || '').trim();
//       if (!code) {
//         delete weekStore[empCode][dayName];
//         return;
//       }
//       const meta = shiftByCode[code] || {};
//       weekStore[empCode][dayName] = {
//         code,
//         name: meta.name || '',
//         fromTime: meta.fromTime || '',
//         toTime: meta.toTime || '',
//         date: dayNum,
//         empName: monthStore.empNames[empCode] || ''
//       };
//     });
//   });
// }


// async function fetchSavedMonthFromServer(year, month1to12, sectionCode) {
//   let tok = window.lastIdToken;
//   if (!tok && typeof loadToken === 'function') {
//     const cached = loadToken();
//     if (cached?.idToken) {
//       tok = cached.idToken;
//       window.lastIdToken = tok;
//       scheduleTokenRefresh?.(cached);
//     }
//   }
//   if (!tok) throw new Error('Missing ID token');

//   const url = APPS_SCRIPT_URL
//     + '?action=loadMonth'
//     + '&id_token=' + encodeURIComponent(tok)
//     + '&year=' + encodeURIComponent(year)
//     + '&month=' + encodeURIComponent(month1to12)
//     + '&sectionCode=' + encodeURIComponent(sectionCode);

//   const res = await fetch(url, { method: 'GET', headers: { 'Accept': 'application/json' }, credentials: 'omit' });
//   const text = await res.text();
//   let data;
//   try { data = JSON.parse(text); } catch { throw new Error('Server did not return JSON'); }
//   if (!data.ok) throw new Error(data.error || 'loadMonth failed');
//   return data; // { ok:true, roster:{ EMP:{[dayNum]:code }}, empNames:{}, daysInMonth }
// }


async function startAppAfterIdentity() {
  // Minimal local fallback for the key name:
  const AUTH_EMAIL_KEY = (window.AUTH_EMAIL_KEY || 'roster.authEmail');

  // 1) Try memory first, then cached token
  if (!window.lastIdToken) {
    const cached = (typeof loadToken === 'function') ? loadToken() : null;
    if (cached && cached.idToken) {
      window.lastIdToken = cached.idToken;
      if (typeof scheduleTokenRefresh === 'function') scheduleTokenRefresh(cached);
    }
  }
  if (!window.lastIdToken) {
    throw new Error('Error: Missing ID token'); // visible in your catch/log
  }

  try {
    // 2) Pull master data from backend
    const raw = await fetchMastersFromServer();

    // === handle unauthorized cleanly and forget remembered email
    if (raw && raw.ok === false && (raw.error === 'unauthorized' || /email not allowed/i.test(String(raw.error || '')))) {
      try { localStorage.removeItem(AUTH_EMAIL_KEY); } catch { }
      if (typeof handleUnauthorized === 'function') {
        handleUnauthorized(raw.email || null);
      } else if (typeof showUnauthorizedIcon === 'function') {       // <-- CHANGED: show small unauthorized icon
        showUnauthorizedIcon(raw.email || null);
      } else if (typeof showAlert === 'function') {
        showAlert(`Access denied${raw.email ? ' (' + raw.email + ')' : ''}. Your Google account is not authorized for this app. Please ask the admin to add you to the allowlist.`, 'error');
      }
      // (removed old showAuthOverlay call)
      return; // Stop here (do not proceed to build UI)
    }

    // === remember authorized email on success (fallback to ID token parsing)
    try {
      function emailFromIdToken(id) {
        try {
          const b = String(id).split('.')[1];
          const json = atob(b.replace(/-/g, '+').replace(/_/g, '/'));
          const p = JSON.parse(json);
          return String(p && p.email || '').toLowerCase();
        } catch { return ''; }
      }
      if (raw && raw.ok) {
        const em = raw.email || emailFromIdToken(window.lastIdToken);   // <-- CHANGED: fallback
        if (em) localStorage.setItem(AUTH_EMAIL_KEY, String(em));
      }
    } catch { }

    // 3) Normalize ONCE and build indices
    const masters = normalizeMasters(raw);

    // 4) Single source of truth used everywhere else
    window.masterData = {
      employees: masters.employees,
      sections: masters.sections,
      shifts: masters.shifts,
      stores: masters.stores,
      employeesBySection: masters.employeesBySection,
      shiftsBySection: masters.shiftsBySection
    };

    // (KEEP) compatibility aliases your UI already reads
    window.MASTERS = masters;
    window.employeesMaster = masters.employees;
    window.sectionsMaster = masters.sections;
    window.shiftsMaster = masters.shifts;
    window.storesMaster = masters.stores;

    // 5) Paint the UI
    if (typeof populateDropdowns === 'function') {
      populateDropdowns();
    }

    // 6) Auto-load the current selection
    const secSel = document.getElementById('sectionInchargeSelect') || document.getElementById('section-incharge-select');
    const ySel = document.getElementById('yearSelect') || document.getElementById('year-select');
    const mSel = document.getElementById('monthSelect') || document.getElementById('month-select');

    const year = ySel ? parseInt(ySel.value, 10) : (new Date().getFullYear());
    const m1 = mSel ? parseInt(mSel.value, 10) : (new Date().getMonth() + 1);
    const currentWeek = ensureWeekDef(year, m1);

    if (secSel && secSel.value) {
      await loadSectionData(secSel.value.trim(), currentWeek, year, m1);
    }

    hideAppLoading();                                   // you already have this
    if (typeof hideLoginGate === 'function') hideLoginGate();  // ðŸ‘ˆ add this
    if (typeof hideAuthOverlay === 'function') hideAuthOverlay();

  } catch (err) {
    console.error('startAppAfterIdentity error:', err);

    // Optional fallback: sample data
    try {
      if (typeof loadSampleData === 'function') {
        await loadSampleData();
        if (typeof populateDropdowns === 'function') populateDropdowns();

        const secSel = document.getElementById('sectionInchargeSelect') || document.getElementById('section-incharge-select');
        const ySel = document.getElementById('yearSelect') || document.getElementById('year-select');
        const mSel = document.getElementById('monthSelect') || document.getElementById('month-select');

        const year = ySel ? parseInt(ySel.value, 10) : (new Date().getFullYear());
        const m1 = mSel ? parseInt(mSel.value, 10) : (new Date().getMonth() + 1);
        const currentWeek = ensureWeekDef(year, m1);
        if (secSel && secSel.value) await loadSectionData(secSel.value.trim(), currentWeek, year, m1);
      }
    } catch (e2) {
      console.error('Sample fallback failed:', e2);
    }

    // <-- CHANGED: show third-party instructions instead of the old overlay when ID token is missing
    const msg = String(err && err.message || '').toLowerCase();
    if (typeof showThirdPartyInstructions === 'function' && (msg.includes('id token') || msg.includes('missing id token'))) {
      showThirdPartyInstructions();
    }
    // (removed old showAuthOverlay call)
  }
}




async function createOrReplaceMonthSheet(masterFolderId, titleForSheet) {
  // delete old if exists
  const q = `name='${titleForSheet}' and '${masterFolderId}' in parents and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
  const list = await gapi.client.drive.files.list({ q, fields: "files(id,name)" });
  if (list.result.files && list.result.files.length) {
    await gapi.client.drive.files.delete({ fileId: list.result.files[0].id });
  }

  // âœ… Create via Sheets API
  const createRes = await gapi.client.sheets.spreadsheets.create({
    resource: {
      properties: { title: titleForSheet }
    }
  });
  const spreadsheetId = createRes.result.spreadsheetId;

  // âœ… Move into the same folder
  await gapi.client.drive.files.update({
    fileId: spreadsheetId,
    addParents: masterFolderId,
    fields: "id, parents"
  });

  return spreadsheetId;
}


async function writeMatrixToSheet(spreadsheetId, values, sheetTitle /*optional*/) {
  // write values to A1 of the first sheet
  await gapi.client.sheets.spreadsheets.values.update({
    spreadsheetId,
    range: "Sheet1!A1",
    valueInputOption: "RAW",
    resource: { values }
  });

  // optional: rename sheet to "August 2025"
  const requests = [];

  if (sheetTitle) {
    requests.push({
      updateSheetProperties: {
        properties: { sheetId: 0, title: sheetTitle },
        fields: "title"
      }
    });
  }

  // freeze header row + first two columns; auto-size columns
  requests.push(
    {
      updateSheetProperties: {
        properties: { sheetId: 0, gridProperties: { frozenRowCount: 1, frozenColumnCount: 2 } },
        fields: "gridProperties.frozenRowCount,gridProperties.frozenColumnCount"
      }
    },
    {
      autoResizeDimensions: {
        dimensions: { sheetId: 0, dimension: "COLUMNS", startIndex: 0, endIndex: Math.min(values[0].length, 60) }
      }
    }
  );

  await gapi.client.sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    resource: { requests }
  });
}

var btnSave = document.getElementById("btnSaveShifts");
if (btnSave) {
  btnSave.addEventListener("click", async function () {
    try {
      const monthSel = document.getElementById("monthSelect") || document.getElementById("month-select");
      const yearSel = document.getElementById("yearSelect") || document.getElementById("year-select");
      const secSel = document.getElementById("sectionInchargeSelect") || document.getElementById("section-incharge-select");

      const month1to12 = monthSel ? parseInt(monthSel.value, 10) : (new Date().getMonth() + 1);
      const year = yearSel ? parseInt(yearSel.value, 10) : (new Date().getFullYear());

      // resolve section we are saving for (as you already have now)
      const sectionCode = (
        (secSel && secSel.value) ||
        window.currentSectionCode ||
        ''
      ).trim();

      if (!(month1to12 >= 1 && month1to12 <= 12)) { showAlert("Please select a valid month.", "error"); return; }
      if (!sectionCode) { showAlert("Please select a section before saving.", "error"); return; }

      const ymKey = String(year) + "-" + String(month1to12).padStart(2, '0');

      // ===== Build roster ONLY for the selected section (unchanged from your code) =====
      const byMonth = window.roster
        && window.roster[sectionCode]
        && window.roster[sectionCode][ymKey];

      if (!byMonth) {
        // Old Google Sheets code - no longer used with Supabase
        console.log("[OLD-SHEETS] Skipping legacy save - using Supabase instead");
        return;
      }

      const normEmpCode = v => String(v || "").replace(/\s+/g, "").toUpperCase();
      const mergedWeeks = {};
      const mergedNames = {};

      const names = byMonth.empNames || {};
      Object.keys(names).forEach(function (empCodeRaw) {
        const empCode = normEmpCode(empCodeRaw);
        if (empCode && !mergedNames[empCode]) mergedNames[empCode] = names[empCodeRaw];
      });

      const weeks = byMonth.weeks || {};
      Object.keys(weeks).forEach(function (wIdx) {
        mergedWeeks[wIdx] = mergedWeeks[wIdx] || {};
        const empMap = weeks[wIdx] || {};
        Object.keys(empMap).forEach(function (empCodeRaw) {
          const empCode = normEmpCode(empCodeRaw);
          mergedWeeks[wIdx][empCode] = mergedWeeks[wIdx][empCode] || {};
          const perDay = empMap[empCodeRaw] || {};
          Object.keys(perDay).forEach(function (dayName) {
            mergedWeeks[wIdx][empCode][dayName] = perDay[dayName];
          });
        });
      });

      showAlert('Saving shifts to server-¦', 'success');

      // --- SHOW the app overlay while saving ---
      showAppLoading('Saving shifts-¦'); // NEW

      const result = await saveShiftsToServer({
        year: year,
        month: month1to12,
        sectionCode: sectionCode,            // required by backend
        roster: {
          weeks: mergedWeeks,
          empNames: mergedNames
        }
      });

      if (result && result.ok) {
        const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(result.spreadsheetId)}/edit`;
        showAlert(`Saved successfully. Open sheet: ${url}`, 'success');

        try {
          // âœ… Use the week the UI is currently on, not "today's" week
          const weekDef = window.currentWeek || ensureWeekDef(year, month1to12);

          // Build section shift list for enrichment (names/from/to)
          const sectionShifts =
            (window.masterData?.shiftsBySection?.[sectionCode]) ||
            (window.shiftsMaster || []).filter(s =>
              String(s['Section_Code'] || s.section_code || s.sectionCode || '') === sectionCode);

          // Load what we just saved and merge only dates in the visible week
          const saved = await fetchSavedMonthFromServer(year, month1to12, sectionCode);
          applySavedMonthToStore(saved, sectionCode, year, month1to12, weekDef, sectionShifts);

          // Repaint the same section + week the user is looking at
          await loadSectionData(sectionCode, weekDef, year, month1to12, { skipSync: true });
        } catch (e) {
          console.warn('Could not refresh saved shifts from server:', e);
        }
      } else {
        showAlert('Save completed, but server did not return ok.', 'error');
      }
    } catch (err) {
      console.error("Save Shifts error:", err);
      showAlert("Failed to save shifts: " + (err.message || err), "error");
    } finally {
      // --- ALWAYS HIDE, even on errors ---
      hideAppLoading(true); // NEW (force-hide to avoid any stuck overlay)
    }
  });
}

/* ====== Supabase roster helpers (front UI) ===== */
async function _getSectionByCode(sectionCode) {
  if (!window.currentTenantId) throw new Error('No tenant');
  const { data, error } = await window.sb
    .from('sections')
    .select('id, section_code')
    .eq('tenant_id', window.currentTenantId)
    .eq('section_code', sectionCode)
    .maybeSingle();
  if (error) throw error;
  return data;
}
async function _getEmployeesBySectionId(sectionId) {
  const { data, error } = await window.sb
    .from('employees')
    .select('id, employee_code, full_name, status, last_working_date')
    .eq('tenant_id', window.currentTenantId)
    .eq('section_id', sectionId)
    .order('full_name', { ascending: true });
  if (error) throw error;
  return (data || []).filter(e => (e.status || '').toUpperCase() === 'ACTIVE');
}
async function _getShiftsBySectionId(sectionId) {
  const { data, error } = await window.sb
    .from('shifts')
    .select('id, shift_code, shift_name, from_time, to_time')
    .eq('tenant_id', window.currentTenantId)
    .eq('section_id', sectionId)
    .eq('is_active', true)
    .order('shift_code', { ascending: true });
  if (error) throw error;
  return data || [];
}
async function _ensureRosterMonth(sectionId, year, month1to12) {
  const { data: existing, error: e1 } = await window.sb
    .from('roster_months')
    .select('id, locked')
    .eq('tenant_id', window.currentTenantId)
    .eq('section_id', sectionId)
    .eq('year', year)
    .eq('month', month1to12)
    .maybeSingle();
  if (e1) throw e1;
  if (existing) return existing;
  const { data, error } = await window.sb
    .from('roster_months')
    .insert({ tenant_id: window.currentTenantId, section_id: sectionId, year, month: month1to12, created_by: window.currentUserId })
    .select('id, locked').single();
  if (error) throw error;
  return data;
}
async function _getRosterEntries(rmId, weekIndex) {
  const { data, error } = await window.sb
    .from('roster_entries')
    .select('id, work_date, employee_id, shift_id, shift_code')
    .eq('tenant_id', window.currentTenantId)
    .eq('roster_month_id', rmId)
    .eq('week_index', weekIndex);
  if (error) throw error;
  return data || [];
}
async function _upsertRosterCell({ rmId, weekIndex, workDate, employeeId, shift }) {
  const payload = {
    tenant_id: window.currentTenantId,
    roster_month_id: rmId,
    week_index: weekIndex,
    work_date: workDate,
    employee_id: employeeId,
    shift_id: shift?.id || null,
    shift_code: shift?.shift_code || null,
    from_time: shift?.from_time || null,
    to_time: shift?.to_time || null,
    created_by: window.currentUserId,
    updated_by: (await window.sb.auth.getUser()).data.user?.id,
    updated_at: new Date().toISOString()
  };
  const { error } = await window.sb
    .from('roster_entries')
    .upsert(payload, { onConflict: 'tenant_id,roster_month_id,week_index,work_date,employee_id' });
  if (error) throw error;
}
function applyEntriesToGrid(entries) {
  entries.forEach(en => {
    const empCode = window._empIdToCode?.[en.employee_id];
    if (!empCode) return;
    const d = new Date(en.work_date + 'T00:00:00');
    const year = d.getFullYear();
    const month1 = d.getMonth() + 1;
    const dateNum = d.getDate();
    const sel = document.querySelector(
      `.shift-select[data-emp="${empCode}"][data-date="${dateNum}"][data-year="${year}"][data-month1="${month1}"]`
    );
    if (sel && en.shift_code) {
      sel.value = en.shift_code;
      sel.dispatchEvent(new Event('change'));
    }
  });
}
async function loadRosterForWeekFromSupabase(sectionCode, currentWeek, year, month1) {
  if (!sectionCode) return;
  const sec = await _getSectionByCode(sectionCode);
  if (!sec?.id) return;
  const [emps, shifts] = await Promise.all([_getEmployeesBySectionId(sec.id), _getShiftsBySectionId(sec.id)]);
  window._empIdToCode = Object.fromEntries(emps.map(e => [e.id, e.employee_code || '']));
  window._empCodeToId = Object.fromEntries(emps.map(e => [(e.employee_code || ''), e.id]));
  window._shiftByCode = Object.fromEntries(shifts.map(s => [s.shift_code, s]));
  const rm = await _ensureRosterMonth(sec.id, year, month1);
  const entries = await _getRosterEntries(rm.id, currentWeek.index);
  applyEntriesToGrid(entries);
}
async function saveRosterFromWindow(sectionCode, currentWeek, year, month1) {
  const sec = await _getSectionByCode(sectionCode);
  if (!sec?.id) throw new Error('Unknown section');
  const emps = await _getEmployeesBySectionId(sec.id);
  const shifts = await _getShiftsBySectionId(sec.id);
  const empCodeToId = Object.fromEntries(emps.map(e => [(e.employee_code || ''), e.id]));
  const shiftByCode = Object.fromEntries(shifts.map(s => [s.shift_code, s]));
  const rm = await _ensureRosterMonth(sec.id, year, month1);
  const ymKey = year + '-' + String(month1).padStart(2, '0');
  const bySection = window.roster?.[sectionCode] || {};
  const byMonth = bySection?.[ymKey] || {};
  const week = byMonth.weeks?.[currentWeek.index] || {};
  const tasks = [];
  for (const empCode of Object.keys(week)) {
    const dayMap = week[empCode];
    const employeeId = empCodeToId[empCode];
    if (!employeeId) continue;
    for (const dayName of Object.keys(dayMap)) {
      const cell = dayMap[dayName];
      const shift = shiftByCode[cell.code] || null;
      const dateISO = `${year}-${String(month1).padStart(2, '0')}-${String(cell.date).padStart(2, '0')}`;
      tasks.push(_upsertRosterCell({ rmId: rm.id, weekIndex: currentWeek.index, workDate: dateISO, employeeId, shift }));
    }
  }
  await Promise.all(tasks);
}

// ===================== Section Master: safe, namespaced enhancers =====================
(function () {
  // Prevent double-init if pasted twice
  window.RSM = window.RSM || {};
  if (window.RSM.sectionEnhancersInit) return;
  window.RSM.sectionEnhancersInit = true;

  const $$ = (idA, idB) => document.getElementById(idA) || (idB ? document.getElementById(idB) : null);

  // ---- Month / Year fallbacks (populate only if empty) ----
  function ensureMonthOptions() {
    const sel = $$("monthSelect", "month-select");
    if (!sel || sel.options.length) return;
    const names = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    names.forEach((n, i) => {
      const o = document.createElement("option");
      o.value = String(i + 1).padStart(2, "0");
      o.textContent = n;
      sel.appendChild(o);
    });
    sel.value = String(new Date().getMonth() + 1).padStart(2, "0");
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function ensureYearOptions(span = 3) {
    const sel = $$("yearSelect", "year-select");
    if (!sel || sel.options.length) return;
    const now = new Date().getFullYear();
    for (let y = now - span; y <= now + span; y++) {
      const o = document.createElement("option");
      o.value = String(y); o.textContent = String(y);
      sel.appendChild(o);
    }
    sel.value = String(now);
    sel.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // ---- Weeks (Monday start), labels with date range ----
  function startOfWeek(d, mondayStart = true) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const day = x.getDay(); const diff = mondayStart ? (day === 0 ? -6 : 1 - day) : -day;
    x.setDate(x.getDate() + diff); x.setHours(0, 0, 0, 0); return x;
  }
  function weeksOfMonth(year, month, mondayStart = true) {
    const first = new Date(year, month - 1, 1);
    const last = new Date(year, month, 0);
    const out = []; let cur = startOfWeek(first, mondayStart);
    while (cur <= last) {
      const s = new Date(cur), e = new Date(cur); e.setDate(e.getDate() + 6); e.setHours(23, 59, 59, 999);
      out.push({ start: s, end: e }); cur.setDate(cur.getDate() + 7);
    }
    return out;
  }
  function formatWeekRangeLabel(start, end) {
    const sM = start.toLocaleString("en-US", { month: "short" });
    const eM = end.toLocaleString("en-US", { month: "short" });
    const sD = start.getDate(), eD = end.getDate();
    const sY = start.getFullYear(), eY = end.getFullYear();
    if (sY !== eY) return `${sM} ${sD}, ${sY}-${eM} ${eD}, ${eY}`;
    if (sM !== eM) return `${sM} ${sD}-${eM} ${eD}`;
    return `${sM} ${sD}-${eD}`;
  }
  function ensureWeekOptionsFromMonth() {
    const weekSel = $$("weekSelect");
    if (!weekSel) return;

    const monthSel = $$("monthSelect", "month-select");
    const yearSel = $$("yearSelect", "year-select");
    const now = new Date();
    const year = parseInt(yearSel?.value || now.getFullYear(), 10);
    const month = parseInt(monthSel?.value || (now.getMonth() + 1), 10);

    const weeks = weeksOfMonth(year, month, /* Monday start */ true);

    // Always rebuild (previous optimization caused stale weeks when counts matched)
    const prevValue = weekSel.value; // remember the currently selected index (1..N)

    weekSel.innerHTML = "";
    weeks.forEach((w, i) => {
      const opt = document.createElement("option");
      opt.value = String(i + 1); // "1".."N"
      opt.textContent = `Week ${i + 1} (${formatWeekRangeLabel(w.start, w.end)})`;
      opt.dataset.startIso = w.start.toISOString().slice(0, 10);
      opt.dataset.endIso = w.end.toISOString().slice(0, 10);
      opt.dataset.startTs = String(w.start.getTime());
      weekSel.appendChild(opt);
    });

    // Choose a reasonable selection
    let newValue = "1";
    if (now.getFullYear() === year && now.getMonth() === month - 1) {
      const idx = weeks.findIndex(w => now >= w.start && now <= w.end);
      newValue = String(idx >= 0 ? idx + 1 : 1);
    } else if (prevValue && parseInt(prevValue, 10) <= weeks.length) {
      // keep the same week index if it exists in the new month
      newValue = prevValue;
    }

    weekSel.value = newValue;

    // Fire change so your existing listeners run, then update header explicitly
    weekSel.dispatchEvent(new Event("change", { bubbles: true }));
    applyWeekDatesToHeader();
  }


  // ---- Add dates to weekday headers in the grid ----
  function getSelectedWeekStart() {
    const weekSel = $$("weekSelect"); if (!weekSel) return null;
    const opt = weekSel.selectedOptions?.[0];
    if (opt?.dataset?.startIso) { const [y, m, d] = opt.dataset.startIso.split("-").map(Number); return new Date(y, m - 1, d); }
    const monthSel = $$("monthSelect", "month-select");
    const yearSel = $$("yearSelect", "year-select");
    const now = new Date();
    const year = parseInt(yearSel?.value || now.getFullYear(), 10);
    const month = parseInt(monthSel?.value || (now.getMonth() + 1), 10);
    const idx = Math.max(0, (parseInt(weekSel.value || "1", 10) - 1));
    return weeksOfMonth(year, month, true)[idx]?.start || null;
  }
  function formatDayShort(d) { return `${d.toLocaleString("en-US", { weekday: "short" })} ${String(d.getDate()).padStart(2, "0")}`; }
  let __rsmUpdatingHeader = false;

  function applyWeekDatesToHeader() {
    if (__rsmUpdatingHeader) return;

    const host = $$("shift-grid-container");
    if (!host) return;

    const start = getSelectedWeekStart();
    if (!start) return;

    const ths = host.querySelectorAll("table thead tr th");
    if (!ths || ths.length < 8) return; // need "Employee" + 7 day columns

    __rsmUpdatingHeader = true;
    try {
      for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        const label = formatDayShort(d); // "Mon 05"

        const th = ths[1 + i]; // keep col 0 = Employee
        // Only write if different to avoid triggering DOM mutations unnecessarily
        if (th.textContent !== label) th.textContent = label;
      }
    } finally {
      __rsmUpdatingHeader = false;
    }
  }

  function startGridObserver() {
    const host = $$("shift-grid-container");
    if (!host) return;

    // Clean up any old observer
    if (window.__rsmGridMO) window.__rsmGridMO.disconnect();

    let scheduled = false;
    const mo = new MutationObserver((mutations) => {
      // Ignore mutations that occur inside THEAD (these are caused by our own header updates)
      const touchesBody = mutations.some((m) => {
        const node = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        const inHead = node && node.closest && node.closest("thead");
        return !inHead;
      });
      if (!touchesBody) return;

      if (!scheduled) {
        scheduled = true;
        requestAnimationFrame(() => {
          scheduled = false;
          applyWeekDatesToHeader();
        });
      }
    });

    mo.observe(host, { childList: true, subtree: true });
    window.__rsmGridMO = mo;
  }


  function initSectionEnhancers() {
    try {
      ensureMonthOptions();
      ensureYearOptions();
      ensureWeekOptionsFromMonth();
      applyWeekDatesToHeader();

      const host = $$("shift-grid-container");
      //   if(host && !window.__rsmGridMO){

      //     window.__rsmGridMO=mo;
      //   }

      startGridObserver();

      $$("monthSelect", "month-select")?.addEventListener("change", ensureWeekOptionsFromMonth);
      $$("yearSelect", "year-select")?.addEventListener("change", ensureWeekOptionsFromMonth);
      $$("weekSelect")?.addEventListener("change", () => setTimeout(applyWeekDatesToHeader, 0));
      $$("btnRefresh")?.addEventListener("click", () => setTimeout(() => {
        ensureMonthOptions(); ensureYearOptions(); ensureWeekOptionsFromMonth(); applyWeekDatesToHeader();
      }, 50));
    } catch (err) { console.error("[RSM] Section enhancers init error:", err); }
  }
  document.addEventListener("DOMContentLoaded", initSectionEnhancers);
})();

// (function ensureMonthlyHosts() {
//   function ensure() {
//     if (document.getElementById("monthly-grid")) return;

//     const parent =
//       document.querySelector(".page-section .card .inner") ||
//       document.getElementById("saved-monthly")?.parentNode ||
//       document.querySelector(".container") || document.body;

//     const wrap = document.createElement("div");
//     wrap.id = "monthly-assignments";
//     wrap.style.marginTop = "20px";
//     wrap.style.overflowX = "auto";

//     const h3 = document.createElement("h3");
//     h3.textContent = "Monthly Assignments";

//     const grid = document.createElement("div");
//     grid.id = "monthly-grid";

//     wrap.appendChild(h3);
//     wrap.appendChild(grid);
//     parent.appendChild(wrap);

//     const extra = document.createElement("div");
//     extra.id = "monthly-assignments-grid";
//     parent.appendChild(extra);
//   }
//   document.addEventListener("DOMContentLoaded", ensure);
// })();

// ---------- Resolvers: always return correct Tenant + Section IDs ----------
(function () {
  window.RSM = window.RSM || {};

  function isUuid(v) {
    return typeof v === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
  }

  // Read current tenant id from whichever place your app hydrates
  function getCurrentTenantId() {
    return (
      window.currentTenantId ||
      window.currentTenant?.id ||
      window.tenant_id ||
      null
    );
  }

  // Read current section id from multiple sources safely
  function getCurrentSectionId() {
    const alias = document.getElementById("sectionSelect")?.value;                 // our hidden alias
    const uiSel = document.getElementById("section-incharge-select")?.value;       // visible select
    const global = window.currentSectionId || window.section_id || null;           // if you set one
    const guess = alias || uiSel || global || "";

    if (isUuid(guess)) return guess;

    // If someone accidentally set year/month into #sectionSelect, ignore it
    return null;
  }

  // Throwing versions you can call inside loaders to stop bad requests
  function requireTenantId() {
    const id = getCurrentTenantId();
    if (!id) { window.showAlert?.("error", "No tenant yet. Please sign in / pick a tenant."); throw new Error("No tenant id"); }
    return id;
  }
  function requireSectionId() {
    const id = getCurrentSectionId();
    if (!id) { window.showAlert?.("error", "Please choose a Section In-charge first."); throw new Error("No section id"); }
    return id;
  }

  window.RSM.getCurrentTenantId = getCurrentTenantId;
  window.RSM.getCurrentSectionId = getCurrentSectionId;
  window.RSM.requireTenantId = requireTenantId;
  window.RSM.requireSectionId = requireSectionId;
})();


// --- Safe wrapper: ensure renderMonthlyAssignments always receives a Date ---
(function () {
  function normalizeBaseDate(d) {
    if (d instanceof Date && !isNaN(d)) return d;

    if (typeof d === "string") {
      // Accept "YYYY-MM" or "YYYY-MM-DD"
      const m = d.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/);
      if (m) {
        const y = +m[1], mo = (+m[2]) - 1, day = m[3] ? +m[3] : 1;
        return new Date(Date.UTC(y, mo, day));
      }
      const t = Date.parse(d);
      if (!isNaN(t)) return new Date(t);
    }

    if (typeof d === "number" && isFinite(d)) return new Date(d);

    // Fallback: use current selections (or today's month)
    const now = new Date();
    const yearSel = document.getElementById("yearSelect") || document.getElementById("year-select");
    const monthSel = document.getElementById("monthSelect") || document.getElementById("month-select");
    const y = parseInt(yearSel?.value || now.getFullYear(), 10);
    const mo = parseInt(monthSel?.value || (now.getMonth() + 1), 10) - 1;
    return new Date(Date.UTC(y, mo, 1));
  }

  const orig = window.renderMonthlyAssignments;
  if (typeof orig === "function") {
    window.renderMonthlyAssignments = function (sectionId, baseDate) {
      return orig.call(this, sectionId, normalizeBaseDate(baseDate));
    };
  }
})();

// ---- Guard renderMonthlyAssignments so baseDate is always a real Date ----
(function () {
  function normalizeBaseDate(d) {
    if (d instanceof Date && !isNaN(d)) return d;

    if (typeof d === "string") {
      // "YYYY-MM" or "YYYY-MM-DD"
      const m = d.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/);
      if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, m[3] ? +m[3] : 1));
      const t = Date.parse(d);
      if (!isNaN(t)) return new Date(t);
    }

    if (typeof d === "number" && isFinite(d)) return new Date(d);

    // Fallback: from current selects, else current month
    const now = new Date();
    const ySel = document.getElementById("yearSelect") || document.getElementById("year-select");
    const mSel = document.getElementById("monthSelect") || document.getElementById("month-select");
    const y = parseInt(ySel?.value || now.getFullYear(), 10);
    const mo = parseInt(mSel?.value || (now.getMonth() + 1), 10) - 1;
    return new Date(Date.UTC(y, mo, 1));
  }

  function wrap(fn) {
    const wrapped = function (sectionId, baseDate) {
      return fn.call(this, sectionId, normalizeBaseDate(baseDate));
    };
    wrapped.__guarded = true;
    return wrapped;
  }

  // If already defined, wrap immediately
  if (typeof window.renderMonthlyAssignments === "function" &&
    !window.renderMonthlyAssignments.__guarded) {
    window.renderMonthlyAssignments = wrap(window.renderMonthlyAssignments);
  }

  // Also intercept future definitions safely
  try {
    Object.defineProperty(window, "renderMonthlyAssignments", {
      configurable: true,
      set(fn) {
        Object.defineProperty(window, "renderMonthlyAssignments", {
          configurable: true,
          writable: true,
          value: wrap(fn)
        });
      },
      get() { return undefined; } // until set above
    });
  } catch {
    // Fallback: short poll until it exists (max ~3s)
    const t = setInterval(() => {
      if (typeof window.renderMonthlyAssignments === "function" &&
        !window.renderMonthlyAssignments.__guarded) {
        window.renderMonthlyAssignments = wrap(window.renderMonthlyAssignments);
        clearInterval(t);
      }
    }, 50);
    setTimeout(() => clearInterval(t), 3000);
  }
})();

// Keep #sectionSelect (hidden) in sync with the visible in-charge select
(function () {
  const src = document.getElementById("section-incharge-select");
  let alias = document.getElementById("sectionSelect");
  if (!alias) {
    alias = document.createElement("input");
    alias.type = "hidden";
    alias.id = "sectionSelect";
    document.body.appendChild(alias);
  }
  function syncSectionAlias() {
    alias.value = src?.value || "";
  }
  document.addEventListener("DOMContentLoaded", syncSectionAlias);
  src?.addEventListener("change", syncSectionAlias);
  // if your code repopulates options async, resync periodically for a bit
  let tries = 0; const t = setInterval(() => { syncSectionAlias(); if (++tries > 40) clearInterval(t); }, 100);
})();

// Keep #sectionSelect (hidden) in sync with the visible in-charge select
(function () {
  // prevent re-initializing
  window.RSM = window.RSM || {};
  if (window.RSM.sectionAliasInit) return;
  window.RSM.sectionAliasInit = true;

  function ensureAliasElement() {
    let alias = document.getElementById("sectionSelect");
    if (!alias) {
      alias = document.createElement("input");
      alias.type = "hidden";
      alias.id = "sectionSelect";
      document.body.appendChild(alias);
    }
    return alias;
  }

  function syncSectionAlias() {
    const src = document.getElementById("section-incharge-select");
    const alias = ensureAliasElement();
    if (src) alias.value = src.value || "";
  }

  document.addEventListener("DOMContentLoaded", () => {
    // initial sync (before/after options load)
    syncSectionAlias();

    // keep in sync on user change
    document.getElementById("section-incharge-select")
      ?.addEventListener("change", syncSectionAlias);

    // options often load async; resync for a short period
    let tries = 0;
    const t = setInterval(() => {
      syncSectionAlias();
      if (++tries > 40) clearInterval(t); // ~4s total
    }, 100);
  });
})();

// ---- Central monthly painter: uses current UI (section + month[/year]) ----
(function () {
  window.RSM = window.RSM || {};
  if (window.RSM.paintMonthly) return; // idempotent

  function getSectionId() {
    return (
      document.getElementById("section-incharge-select")?.value ||
      document.getElementById("sectionSelect")?.value ||
      ""
    );
  }
  function getMonthBaseUTC() {
    const now = new Date();
    const y = parseInt(
      (document.getElementById("yearSelect") || document.getElementById("year-select"))?.value
      || now.getUTCFullYear(), 10);
    const m = parseInt(
      (document.getElementById("monthSelect") || document.getElementById("month-select"))?.value
      || (now.getUTCMonth() + 1), 10);
    return new Date(Date.UTC(y, m - 1, 1));
  }

  async function paintMonthly() {
    const sectionId = getSectionId();
    if (!sectionId) return;                         // wait until user picks a section
    const baseDate = getMonthBaseUTC();

    // Your existing renderer; we don't change its internals
    if (typeof window.renderMonthlyAssignments === "function") {
      await window.renderMonthlyAssignments(sectionId, baseDate);
    }

    // If you also have a separate matrix refresher, call it (optional)
    if (typeof window.refreshMonthlyGridForCurrentMonth === "function") {
      await window.refreshMonthlyGridForCurrentMonth();
    }
  }

  window.RSM.paintMonthly = paintMonthly;
})();

// ---- After-save hook: repaint monthly panels when a save succeeds ----
(function () {
  window.RSM = window.RSM || {};

  function patch(name) {
    const fn = window[name];
    if (typeof fn !== "function" || fn.__rsmPatched) return;
    window[name] = async function (...args) {
      const result = await fn.apply(this, args);
      try { await window.RSM.paintMonthly?.(); } catch { }
      return result;
    };
    window[name].__rsmPatched = true;
  }

  // Patch both common save entry points; only the one you use will run
  patch("saveRosterForSelected");  // often used on Section page
  patch("saveSectionRoster");      // alternative naming in some builds
})();

// ---- Wire UI controls to repaint the monthly panels ----
(function () {
  const map = {
    // dropdowns
    "section-incharge-select": "change",
    "sectionSelect": "change",
    "monthSelect": "change",
    "month-select": "change",
    "yearSelect": "change",
    "year-select": "change",
    // buttons
    "btnRefresh": "click"
  };

  function wire(id, evt) {
    const el = document.getElementById(id);
    if (!el || el.__rsmMonthlyWired) return;
    el.addEventListener(evt, () => setTimeout(() => window.RSM.paintMonthly?.(), 0));
    el.__rsmMonthlyWired = true;
  }

  document.addEventListener("DOMContentLoaded", () => {
    Object.entries(map).forEach(([id, evt]) => wire(id, evt));
    // initial render if a section is already selected
    setTimeout(() => window.RSM.paintMonthly?.(), 0);
  });
})();

// ---- Optional: repaint on week change too ----
(function () {
  const wk = document.getElementById("weekSelect");
  if (!wk || wk.__rsmMonthlyWired) return;
  wk.addEventListener("change", () => setTimeout(() => window.RSM.paintMonthly?.(), 0));
  wk.__rsmMonthlyWired = true;
})();

(function wireMonthlyRepaint() {
  const repaint = () => {
    const sec =
      document.getElementById("section-incharge-select")?.value ||
      document.getElementById("sectionSelect")?.value || "";
    if (!sec) return;

    const now = new Date();
    const ySel = document.getElementById("yearSelect") || document.getElementById("year-select");
    const mSel = document.getElementById("monthSelect") || document.getElementById("month-select");
    const y = parseInt(ySel?.value || now.getUTCFullYear(), 10);
    const m = parseInt(mSel?.value || (now.getUTCMonth() + 1), 10);
    const base = new Date(Date.UTC(y, m - 1, 1));
    window.renderMonthlyAssignments?.(sec, base);
  };

  ["section-incharge-select", "sectionSelect", "monthSelect", "month-select", "yearSelect", "year-select"]
    .forEach(id => document.getElementById(id)?.addEventListener("change", () => setTimeout(repaint, 0)));
})();

document.getElementById("weekSelect")
  ?.addEventListener("change", () => setTimeout(() => refreshMonthlyGridForCurrentMonth(), 0));

// === Canonical monthly painter (idempotent) ===
(function () {
  window.RSM = window.RSM || {};
  if (window.RSM.paintMonthly) return;

  function getSectionId() {
    return (
      document.getElementById("section-incharge-select")?.value ||
      document.getElementById("sectionSelect")?.value || ""
    );
  }
  function getSelectedMonthBaseUTC() {
    const now = new Date();
    const ySel = document.getElementById("yearSelect") || document.getElementById("year-select");
    const mSel = document.getElementById("monthSelect") || document.getElementById("month-select");
    const y = parseInt(ySel?.value || now.getUTCFullYear(), 10);
    const m = parseInt(mSel?.value || (now.getUTCMonth() + 1), 10);
    return new Date(Date.UTC(y, m - 1, 1));
  }

  let inflight = false; // prevent overlapping renders
  async function paintMonthly() {
    const sectionId = getSectionId();
    if (!sectionId) return;
    if (inflight) return; // coalesce rapid changes
    inflight = true;
    try {
      // Clear old table quickly so it-™s obvious we-™re repainting (optional)
      const host = document.getElementById("monthlyAssignmentsTable");
      if (host) host.innerHTML = "";

      const baseDate = getSelectedMonthBaseUTC();
      await window.renderMonthlyAssignments?.(sectionId, baseDate);
      // If you also expose a matrix refresher, call it (optional)
      await window.refreshMonthlyGridForCurrentMonth?.();
    } finally {
      inflight = false;
    }
  }

  window.RSM.paintMonthly = paintMonthly;
})();

// === Wire UI -> repaint monthly table ===
(function () {
  const events = {
    "section-incharge-select": "change",
    "sectionSelect": "change",   // hidden alias
    "monthSelect": "change",
    "month-select": "change",   // in case old id exists
    "yearSelect": "change",
    "year-select": "change",
    "weekSelect": "change",   // optional but expected
    "btnRefresh": "click",
  };

  function wire(id, evt) {
    const el = document.getElementById(id);
    if (!el || el.__rsmMonthlyWired) return;
    el.addEventListener(evt, () => setTimeout(() => window.RSM.paintMonthly?.(), 0));
    el.__rsmMonthlyWired = true;
  }

  document.addEventListener("DOMContentLoaded", () => {
    Object.entries(events).forEach(([id, evt]) => wire(id, evt));
    // initial paint if a section is preselected
    setTimeout(() => window.RSM.paintMonthly?.(), 0);
  });
})();

// === Rebuild Week options from the selected Month/Year, then repaint ===
(function () {
  window.RSM = window.RSM || {};

  // helper: Monday-start week
  function startOfWeek(d) {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dow = x.getUTCDay();                  // 0..6 (Sun..Sat)
    const shift = (dow === 0 ? -6 : 1 - dow);   // Monday = 1
    x.setUTCDate(x.getUTCDate() + shift);
    return x;
  }

  function weeksOfMonthUTC(y, m) {
    // y=full year, m=1..12
    const first = new Date(Date.UTC(y, m - 1, 1));
    const last = new Date(Date.UTC(y, m, 0));
    const out = [];
    let cur = startOfWeek(first);
    while (cur <= last) {
      const s = new Date(cur);
      const e = new Date(cur); e.setUTCDate(e.getUTCDate() + 6);
      out.push({ start: s, end: e });
      cur.setUTCDate(cur.getUTCDate() + 7);
    }
    return out;
  }

  function ensureWeekOptionsFromMonth() {
    const weekSel = document.getElementById("weekSelect");
    const monthSel = document.getElementById("monthSelect") || document.getElementById("month-select");
    const yearSel = document.getElementById("yearSelect") || document.getElementById("year-select");
    if (!weekSel || !monthSel) return;

    const now = new Date();
    const Y = parseInt(yearSel?.value || now.getUTCFullYear(), 10);
    const M = parseInt(monthSel.value || (now.getUTCMonth() + 1), 10);

    const weeks = weeksOfMonthUTC(Y, M);
    // Always rebuild (do NOT compare counts; that caused stale weeks)
    const prev = weekSel.value;
    weekSel.innerHTML = "";
    weeks.forEach((w, i) => {
      const opt = document.createElement("option");
      opt.value = String(i + 1);
      opt.textContent = `Week ${i + 1} (${w.start.toLocaleString('en-US', { month: 'short', day: '2-digit' })}-${w.end.toLocaleString('en-US', { month: 'short', day: '2-digit' })})`;
      opt.dataset.startIso = w.start.toISOString().slice(0, 10);
      weekSel.appendChild(opt);
    });

    // pick a sensible default
    let newValue = "1";
    if (now.getUTCFullYear() === Y && (now.getUTCMonth() + 1) === M) {
      const idx = weeks.findIndex(w => now >= w.start && now <= w.end);
      newValue = String(idx >= 0 ? idx + 1 : 1);
    } else if (prev && parseInt(prev, 10) <= weeks.length) {
      newValue = prev;
    }
    weekSel.value = newValue;

    // notify anyone listening (your weekly grid logger will print the new week)
    weekSel.dispatchEvent(new Event("change", { bubbles: true }));
  }

  // expose for reuse
  window.RSM.ensureWeekOptionsFromMonth = ensureWeekOptionsFromMonth;

  // Wire Month/Year -> rebuild weeks -> repaint month table
  function onMonthOrYearChange() {
    ensureWeekOptionsFromMonth();
    // repaint the Saved Shifts - Monthly for the newly selected month
    setTimeout(() => window.RSM.paintMonthly?.(), 0);
  }

  (document.getElementById("monthSelect") || document.getElementById("month-select"))
    ?.addEventListener("change", onMonthOrYearChange);
  (document.getElementById("yearSelect") || document.getElementById("year-select"))
    ?.addEventListener("change", onMonthOrYearChange);
})();

// === Keep the monthly table in sync when Week changes ===
(function () {
  const wk = document.getElementById("weekSelect");
  if (!wk || wk.__rsmMonthlySync) return;
  wk.__rsmMonthlySync = true;
  wk.addEventListener("change", () => {
    // your weekly grid already updates; repaint monthly to match selected month
    setTimeout(() => window.RSM.paintMonthly?.(), 0);
  });
})();
// === Month drives everything: rebuild weeks & repaint monthly table ===
(function () {
  // idempotent
  if (window.__rsmMonthWired) return;
  window.__rsmMonthWired = true;

  // --- helpers
  function $id(idA, idB) {
    return document.getElementById(idA) || (idB && document.getElementById(idB)) || null;
  }
  function getSectionId() {
    return $id("section-incharge-select")?.value || $id("sectionSelect")?.value || "";
  }
  function selectedYear() {
    const now = new Date();
    const y = ($id("yearSelect", "year-select")?.value || now.getUTCFullYear());
    return parseInt(y, 10);
  }
  function selectedMonth() {
    const now = new Date();
    const m = ($id("monthSelect", "month-select")?.value || (now.getUTCMonth() + 1));
    return parseInt(m, 10); // handles "04" or "4"
  }
  function monthBaseUTC() {
    return new Date(Date.UTC(selectedYear(), selectedMonth() - 1, 1));
  }

  // Monday-start week
  function startOfWeekUTC(d) {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dow = x.getUTCDay();                 // 0..6 (Sun..Sat)
    const shift = (dow === 0 ? -6 : 1 - dow);  // Monday = 1
    x.setUTCDate(x.getUTCDate() + shift);
    return x;
  }
  function weeksOfMonthUTC(y, m) { // m = 1..12
    const first = new Date(Date.UTC(y, m - 1, 1));
    const last = new Date(Date.UTC(y, m, 0));
    const out = [];
    let cur = startOfWeekUTC(first);
    while (cur <= last) {
      const s = new Date(cur);
      const e = new Date(cur); e.setUTCDate(e.getUTCDate() + 6);
      out.push({ start: s, end: e });
      cur.setUTCDate(cur.getUTCDate() + 7);
    }
    return out;
  }

  function rebuildWeeksForSelectedMonth() {
    const wk = $id("weekSelect");
    if (!wk) return;
    const y = selectedYear();
    const m = selectedMonth();
    const weeks = weeksOfMonthUTC(y, m);

    // Always rebuild; no early exit (prevents stale September weeks)
    const prev = wk.value;
    wk.innerHTML = "";
    weeks.forEach((w, i) => {
      const opt = document.createElement("option");
      opt.value = String(i + 1);
      opt.textContent =
        `Week ${i + 1} (${w.start.toLocaleString('en-US', { month: 'short', day: '2-digit' })}-${w.end.toLocaleString('en-US', { month: 'short', day: '2-digit' })})`;
      opt.dataset.startIso = w.start.toISOString().slice(0, 10);
      wk.appendChild(opt);
    });

    // pick a sensible default
    let newVal = "1";
    const now = new Date();
    if (now.getUTCFullYear() === y && (now.getUTCMonth() + 1) === m) {
      const idx = weeks.findIndex(w => now >= w.start && now <= w.end);
      newVal = String(idx >= 0 ? idx + 1 : 1);
    } else if (prev && parseInt(prev, 10) <= weeks.length) {
      newVal = prev;
    }
    wk.value = newVal;

    // notify existing weekly listeners (your console will now log April weeks, not September)
    wk.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function repaintMonthlyForSelectedMonth() {
    const sec = getSectionId();
    if (!sec) return;
    const base = monthBaseUTC();
    // Force the monthly table to the selected month
    window.renderMonthlyAssignments?.(sec, base);
  }

  function onMonthOrYearChange() {
    rebuildWeeksForSelectedMonth();   // updates #weekSelect for the chosen month
    // repaint the Saved Shifts - Monthly to this month (even if no shifts exist)
    setTimeout(repaintMonthlyForSelectedMonth, 0);
  }

  // Wire month/year changes
  $id("monthSelect", "month-select")?.addEventListener("change", onMonthOrYearChange);
  $id("yearSelect", "year-select")?.addEventListener("change", onMonthOrYearChange);

  // Initial sync once DOM is ready (handles first paint)
  document.addEventListener("DOMContentLoaded", () => {
    // build weeks for the default month shown in the dropdowns
    rebuildWeeksForSelectedMonth();
    // then paint the monthly grid for that month
    setTimeout(repaintMonthlyForSelectedMonth, 0);
  });
})();
// === Keep monthly table synced when Week is changed ===
(function () {
  const wk = document.getElementById("weekSelect");
  if (!wk || wk.__rsmMonthSync) return;
  wk.__rsmMonthSync = true;
  wk.addEventListener("change", () => {
    const sec = document.getElementById("section-incharge-select")?.value
      || document.getElementById("sectionSelect")?.value || "";
    if (!sec) return;
    const y = (document.getElementById("yearSelect") || document.getElementById("year-select"))?.value;
    const m = (document.getElementById("monthSelect") || document.getElementById("month-select"))?.value;
    const base = new Date(Date.UTC(parseInt(y || new Date().getUTCFullYear(), 10), parseInt(m || new Date().getUTCMonth() + 1, 10) - 1, 1));
    window.renderMonthlyAssignments?.(sec, base);
  });
})();

// Ensure monthSelect/month-select have correct values "1".."12" and fire change
(function () {
  if (window.__rsmMonthEnsure) return;
  window.__rsmMonthEnsure = true;

  function ensureMonthOptions() {
    const sel = document.getElementById('monthSelect') || document.getElementById('month-select');
    if (!sel) return;

    // If options are missing or have empty/duplicate values, rebuild.
    const bad = !sel.options.length ||
      [...sel.options].some(o => !o.value || isNaN(parseInt(o.value, 10)));

    if (bad) {
      const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      const prev = sel.value;
      sel.innerHTML = '';
      for (let i = 1; i <= 12; i++) {
        const opt = document.createElement('option');
        opt.value = String(i);               // "1".."12"  (simple, no zero-pad)
        opt.textContent = monthNames[i - 1];
        sel.appendChild(opt);
      }
      if (prev && +prev >= 1 && +prev <= 12) sel.value = prev;
      else sel.value = String((new Date().getUTCMonth()) + 1);
      // let downstream listeners run
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  document.addEventListener('DOMContentLoaded', ensureMonthOptions);
  // In case the page dynamic-loads the control later:
  setTimeout(ensureMonthOptions, 300);
})();

// Month -> rebuild week list -> repaint monthly grid (always)
(function () {
  if (window.__rsmMonthWire) return;
  window.__rsmMonthWire = true;

  function $id(a, b) { return document.getElementById(a) || (b && document.getElementById(b)) || null; }
  function selectedYear() {
    const now = new Date();
    return parseInt(($id('yearSelect', 'year-select')?.value || now.getUTCFullYear()), 10);
  }
  function selectedMonth() {
    const now = new Date();
    return parseInt(($id('monthSelect', 'month-select')?.value || (now.getUTCMonth() + 1)), 10);
  }
  function monthBaseUTC() {
    return new Date(Date.UTC(selectedYear(), selectedMonth() - 1, 1));
  }

  // Build Week options for chosen month (always rebuild)
  function rebuildWeeks() {
    const wk = $id('weekSelect');
    if (!wk) return;
    const y = selectedYear(), m = selectedMonth();
    const first = new Date(Date.UTC(y, m - 1, 1));
    const last = new Date(Date.UTC(y, m, 0));
    function startOfWeekUTC(d) {
      const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
      const dow = x.getUTCDay(); const shift = (dow === 0 ? -6 : 1 - dow);
      x.setUTCDate(x.getUTCDate() + shift); return x;
    }
    const weeks = [];
    let cur = startOfWeekUTC(first);
    while (cur <= last) {
      const s = new Date(cur), e = new Date(cur); e.setUTCDate(e.getUTCDate() + 6);
      weeks.push({ s, e });
      cur.setUTCDate(cur.getUTCDate() + 7);
    }

    const prev = wk.value;
    wk.innerHTML = '';
    weeks.forEach((w, i) => {
      const o = document.createElement('option');
      o.value = String(i + 1);
      o.textContent = `Week ${i + 1} (${w.s.toLocaleString('en-US', { month: 'short', day: '2-digit' })}-${w.e.toLocaleString('en-US', { month: 'short', day: '2-digit' })})`;
      o.dataset.startIso = w.s.toISOString().slice(0, 10);
      wk.appendChild(o);
    });
    // choose sensible default
    const now = new Date();
    let newVal = '1';
    if (now.getUTCFullYear() === y && (now.getUTCMonth() + 1) === m) {
      const idx = weeks.findIndex(w => now >= w.s && now <= w.e);
      newVal = String(idx >= 0 ? idx + 1 : 1);
    } else if (prev && parseInt(prev, 10) <= weeks.length) {
      newVal = prev;
    }
    wk.value = newVal;
    // ping weekly listeners (your [week] log should now change away from September)
    wk.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function paintMonthly() {
    const sec = $id('section-incharge-select')?.value || $id('sectionSelect')?.value || '';
    if (!sec) return;
    window.renderMonthlyAssignments?.(sec, monthBaseUTC());
  }

  function onMonthOrYear() {
    console.log('[MONTH] changed to', selectedYear(), selectedMonth()); // debug
    rebuildWeeks();
    setTimeout(paintMonthly, 0);
  }

  $id('monthSelect', 'month-select')?.addEventListener('change', onMonthOrYear);
  $id('yearSelect', 'year-select')?.addEventListener('change', onMonthOrYear);

  document.addEventListener('DOMContentLoaded', () => {
    rebuildWeeks();
    setTimeout(paintMonthly, 0);
  });
})();

(function () {
  const el = document.getElementById('monthSelect') || document.getElementById('month-select');
  if (!el || el.__dbg) return;
  el.__dbg = true;
  el.addEventListener('change', () => console.log('[DBG] monthSelect value=', el.value, 'label=', el.selectedOptions?.[0]?.textContent));
})();

// Month/Year -> repaint "Saved Shifts - Monthly"
(function () {
  if (window.__rsmMonthWire) return;
  window.__rsmMonthWire = true;

  function repaintMonthlyFromDropdowns() {
    const sectionId =
      document.getElementById("section-incharge-select")?.value ||
      document.getElementById("sectionSelect")?.value || "";
    if (!sectionId) return;

    const yEl = document.getElementById("yearSelect") || document.getElementById("year-select");
    const mEl = document.getElementById("monthSelect") || document.getElementById("month-select");
    const now = new Date();
    const y = parseInt(yEl?.value || now.getUTCFullYear(), 10);
    const m = parseInt(mEl?.value || (now.getUTCMonth() + 1), 10);
    const base = new Date(Date.UTC(y, m - 1, 1));
    window.renderMonthlyAssignments?.(sectionId, base);
  }

  const monthEl = document.getElementById("monthSelect") || document.getElementById("month-select");
  const yearEl = document.getElementById("yearSelect") || document.getElementById("year-select");

  monthEl?.addEventListener("change", repaintMonthlyFromDropdowns);
  yearEl?.addEventListener("change", repaintMonthlyFromDropdowns);

  // first paint after DOM ready (honors the dropdown defaults)
  document.addEventListener("DOMContentLoaded", () => setTimeout(repaintMonthlyFromDropdowns, 0));
})();

(function () {
  if (window.__rsmWeeksWire) return;
  window.__rsmWeeksWire = true;

  function startOfWeekUTC(d) {
    const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dow = x.getUTCDay();
    const shift = (dow === 0 ? -6 : 1 - dow);
    x.setUTCDate(x.getUTCDate() + shift);
    return x;
  }

  function rebuildWeeks() {
    const wk = document.getElementById("weekSelect");
    const yEl = document.getElementById("yearSelect") || document.getElementById("year-select");
    const mEl = document.getElementById("monthSelect") || document.getElementById("month-select");
    if (!wk || !mEl) return;

    const now = new Date();
    const y = parseInt(yEl?.value || now.getUTCFullYear(), 10);
    const m = parseInt(mEl?.value || (now.getUTCMonth() + 1), 10);

    const first = new Date(Date.UTC(y, m - 1, 1));
    const last = new Date(Date.UTC(y, m, 0));
    const weeks = [];
    let cur = startOfWeekUTC(first);
    while (cur <= last) {
      const s = new Date(cur);
      const e = new Date(cur); e.setUTCDate(e.getUTCDate() + 6);
      weeks.push({ s, e });
      cur.setUTCDate(cur.getUTCDate() + 7);
    }

    const prev = wk.value;
    wk.innerHTML = "";
    weeks.forEach((w, i) => {
      const opt = document.createElement("option");
      opt.value = String(i + 1);
      opt.textContent =
        `Week ${i + 1} (${w.s.toLocaleString('en-US', { month: 'short', day: '2-digit' })}-${w.e.toLocaleString('en-US', { month: 'short', day: '2-digit' })})`;
      opt.dataset.startIso = w.s.toISOString().slice(0, 10);
      wk.appendChild(opt);
    });
    wk.value = prev && parseInt(prev, 10) <= weeks.length ? prev : "1";
    wk.dispatchEvent(new Event("change", { bubbles: true }));
  }

  const monthEl = document.getElementById("monthSelect") || document.getElementById("month-select");
  const yearEl = document.getElementById("yearSelect") || document.getElementById("year-select");
  monthEl?.addEventListener("change", rebuildWeeks);
  yearEl?.addEventListener("change", rebuildWeeks);

  document.addEventListener("DOMContentLoaded", rebuildWeeks);
})();

document.getElementById("monthSelect")?.addEventListener("change", loadRosterForSelected);
document.getElementById("yearSelect")?.addEventListener("change", loadRosterForSelected);

// Add this to the end of your app.js file, after all existing code
// This will override and fix the monthly grid issues

(function fixMonthlyGrid() {
  console.log('[MONTHLY-FIX] Initializing fixed monthly grid handler');

  // Consolidated monthly renderer with proper error handling
  window.renderMonthlyAssignmentsSafe = async function (sectionId, baseDate) {
    const host = document.getElementById('monthlyAssignmentsTable');
    const loader = document.getElementById('monthly-grid-loader');

    if (!host) {
      console.warn('[MONTHLY] Host element #monthlyAssignmentsTable not found');
      return;
    }

    // Show loader and clear content
    console.log('[MONTHLY-LOADER] Loader element found:', !!loader);
    if (loader) {
      loader.style.display = 'block';
      console.log('[MONTHLY-LOADER] Loader display set to block');
    } else {
      console.warn('[MONTHLY-LOADER] Loader element not found!');
    }
    host.innerHTML = '';

    try {
      // Validate inputs - this function should only be called with valid section/date
      if (!sectionId || !baseDate) {
        console.warn('[MONTHLY] Called without section or date - should not happen');
        return;
      }

      // Check authentication
      if (!window.currentTenantId) {
        if (loader) loader.style.display = 'none';
        host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">Please sign in first</div>';
        return;
      }

      // Check Supabase client
      if (!window.sb) {
        if (loader) loader.style.display = 'none';
        host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">Database connection not available</div>';
        return;
      }

      console.log('[MONTHLY] Rendering for section:', sectionId, 'month:', baseDate.toISOString().slice(0, 10));

      // Normalize baseDate to start of month
      const year = baseDate.getUTCFullYear();
      const month = baseDate.getUTCMonth(); // 0..11
      const monthStart = new Date(Date.UTC(year, month, 1));
      const nextMonth = new Date(Date.UTC(year, month + 1, 1));
      const daysInMonth = Math.round((nextMonth - monthStart) / 86400000);

      // Handle both UUID and section code formats
      let actualSectionId = sectionId;
      if (!sectionId.match(/^[0-9a-f-]{36}$/i)) {
        // It's a section code, need to look up the UUID
        const { data: sectionData, error: sectionError } = await window.sb
          .from('sections')
          .select('id')
          .eq('tenant_id', window.currentTenantId)
          .eq('section_code', sectionId)
          .maybeSingle();

        if (sectionError) {
          console.error('[MONTHLY] Section lookup error:', sectionError);
          if (loader) loader.style.display = 'none';
          host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">Error loading section data</div>';
          return;
        }

        if (!sectionData) {
          if (loader) loader.style.display = 'none';
          host.innerHTML = '<div style="padding:20px;text-align:center;color:#9fb0c9;">Section not found</div>';
          return;
        }

        actualSectionId = sectionData.id;
      }

      // Get employees in this section
      const { data: employees, error: empErr } = await window.sb
        .from('employees')
        .select('id, full_name, employee_code')
        .eq('tenant_id', window.currentTenantId)
        .eq('section_id', actualSectionId)
        .order('full_name');

      if (empErr) {
        console.error('[MONTHLY] Employees error:', empErr);
        if (loader) loader.style.display = 'none';
        host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">Error loading employees</div>';
        return;
      }

      // Get shifts for this section
      const { data: shifts, error: shiftErr } = await window.sb
        .from('shifts')
        .select('id, shift_code, from_time, to_time')
        .eq('tenant_id', window.currentTenantId)
        .eq('section_id', actualSectionId)
        .eq('is_active', true);

      if (shiftErr) {
        console.error('[MONTHLY] Shifts error:', shiftErr);
        if (loader) loader.style.display = 'none';
        host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">Error loading shifts</div>';
        return;
      }

      // Cache shifts for quick lookup
      const shiftsById = new Map((shifts || []).map(s => [s.id, s]));

      // Get assignments for this month
      const { data: rows, error: rowErr } = await window.sb
        .from('shift_assignments')
        .select('employee_id, shift_id, work_date')
        .eq('tenant_id', window.currentTenantId)
        .eq('section_id', actualSectionId)
        .gte('work_date', monthStart.toISOString().slice(0, 10))
        .lt('work_date', nextMonth.toISOString().slice(0, 10));

      if (rowErr) {
        console.error('[MONTHLY] Assignments error:', rowErr);
        // Don't fail completely, just show empty grid
        console.warn('[MONTHLY] Continuing with empty assignments');
      }

      // Build lookup grid: employee_id -> day -> shift_code
      const grid = new Map();
      (rows || []).forEach(r => {
        const d = new Date(r.work_date + 'T00:00:00Z');
        const day = d.getUTCDate();
        if (!grid.has(r.employee_id)) grid.set(r.employee_id, new Map());
        const shift = shiftsById.get(r.shift_id);
        grid.get(r.employee_id).set(day, shift?.shift_code || '-¢');
      });

      // Build HTML table
      const thDays = Array.from({ length: daysInMonth }, (_, i) => `<th>${i + 1}</th>`).join('');
      const head = `<thead><tr><th>Employee</th>${thDays}</tr></thead>`;

      let bodyRows = '';
      if (!employees || employees.length === 0) {
        bodyRows = `<tr><td colspan="${daysInMonth + 1}" style="text-align:center;color:#9fb0c9;padding:20px">No employees found in this section</td></tr>`;
      } else {
        bodyRows = employees.map(e => {
          const rowMap = grid.get(e.id) || new Map();
          const tds = Array.from({ length: daysInMonth }, (_, i) => {
            const d = i + 1;
            const val = rowMap.get(d) || '';
            return `<td style="text-align:center">${val}</td>`;
          }).join('');
          const label = `${e.full_name}${e.employee_code ? ' (' + e.employee_code + ')' : ''}`;
          return `<tr><td style="font-weight:600">${label}</td>${tds}</tr>`;
        }).join('');
      }

      const tableHTML = `
        <div style="overflow-x:auto; border:1px solid rgba(255,255,255,0.12); border-radius:12px;">
          <table class="monthly-board" style="width:100%; border-collapse:collapse; font-size:13px;">
            ${head}
            <tbody>${bodyRows}</tbody>
          </table>
        </div>
      `;

      host.innerHTML = tableHTML;

      // Hide loader immediately after setting content
      console.log('[MONTHLY-LOADER] CRITICAL: About to hide loader');
      console.log('[MONTHLY-LOADER] CRITICAL: Loader element:', loader);
      console.log('[MONTHLY-LOADER] CRITICAL: Loader display before:', loader?.style.display);
      if (loader) {
        loader.style.display = 'none';
        console.log('[MONTHLY-LOADER] CRITICAL: Loader display after:', loader.style.display);
        console.log('[MONTHLY-LOADER] CRITICAL: Loader is now hidden');
      } else {
        console.error('[MONTHLY-LOADER] CRITICAL: Loader element is NULL/undefined!');
      }

      // Add CSS if not present
      if (!document.getElementById('monthly-board-css')) {
        const style = document.createElement('style');
        style.id = 'monthly-board-css';
        style.textContent = `
          .monthly-board th, .monthly-board td {
            padding: 8px 6px;
            border-bottom: 1px solid rgba(255,255,255,0.08);
            border-right: 1px solid rgba(255,255,255,0.05);
          }
          .monthly-board th {
            background: rgba(255,255,255,0.06);
            font-weight: 700;
            text-align: center;
            position: sticky;
            top: 0;
          }
          .monthly-board th:first-child { text-align: left; }
          .monthly-board td:first-child {
            background: rgba(255,255,255,0.02);
            position: sticky;
            left: 0;
            min-width: 200px;
          }
        `;
        document.head.appendChild(style);
      }

      console.log('[MONTHLY] Successfully rendered', employees.length, 'employees for', daysInMonth, 'days');

      // Hide loader after successful render
      console.log('[MONTHLY-LOADER] Hiding loader after successful render');
      if (loader) {
        loader.style.display = 'none';
        console.log('[MONTHLY-LOADER] Loader hidden');
      } else {
        console.warn('[MONTHLY-LOADER] Loader element not found when trying to hide');
      }

    } catch (error) {
      console.error('[MONTHLY] Unexpected error:', error);
      if (loader) loader.style.display = 'none';
      host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">An error occurred while loading the monthly view</div>';
    }
  };

  // Override the original function
  window.renderMonthlyAssignments = window.renderMonthlyAssignmentsSafe;

  // Single, clean event handler system
  function paintMonthlyGrid() {
    const sectionSelect = document.getElementById('section-incharge-select');
    const monthSelect = document.getElementById('monthSelect') || document.getElementById('month-select');
    const yearSelect = document.getElementById('yearSelect') || document.getElementById('year-select');

    const sectionId = sectionSelect?.value || '';
    if (!sectionId) {
      // Don't hide loader or show message - just keep loader visible until section is selected
      return;
    }

    const now = new Date();
    const year = parseInt(yearSelect?.value || now.getFullYear(), 10);
    const month = parseInt(monthSelect?.value || (now.getMonth() + 1), 10);
    const baseDate = new Date(Date.UTC(year, month - 1, 1));

    console.log('[MONTHLY] Triggering paint for:', sectionId, baseDate.toISOString().slice(0, 10));
    window.renderMonthlyAssignmentsSafe(sectionId, baseDate);
  }

  // Clean event wiring (remove any existing handlers first)
  function wireEvents() {
    const elements = [
      'section-incharge-select',
      'monthSelect', 'month-select',
      'yearSelect', 'year-select',
      'weekSelect',
      'btnRefresh'
    ];

    elements.forEach(id => {
      const el = document.getElementById(id);
      if (el && !el.__monthlyFixed) {
        el.__monthlyFixed = true;
        const eventType = id === 'btnRefresh' ? 'click' : 'change';
        el.addEventListener(eventType, () => {
          setTimeout(paintMonthlyGrid, 100); // Small delay to ensure state is updated
        });
        console.log('[MONTHLY] Wired event for', id);
      }
    });
  }

  // Initialize
  function initialize() {
    wireEvents();

    // Initial paint after a short delay
    setTimeout(() => {
      console.log('[MONTHLY] Initial paint');
      paintMonthlyGrid();
    }, 500);
  }

  // Run initialization
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize);
  } else {
    initialize();
  }

  console.log('[MONTHLY-FIX] Fixed monthly grid handler initialized');
})();

// Add this to your app.js to fix the date handling issue
// This ensures consistent date handling throughout the app

(function fixDateHandling() {
  console.log('[DATE-FIX] Applying consistent date handling');

  // Helper: Convert date to YYYY-MM-DD in LOCAL timezone (no UTC conversion)
  function toLocalDateString(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Helper: Parse YYYY-MM-DD as LOCAL date (not UTC)
  function fromLocalDateString(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d); // Creates local date
  }

  // Fix the collector to ensure consistent local date strings
  window.collectRosterGridForSave = function (weekStartISO) {
    const host = document.getElementById("shift-grid-container");
    if (!host) return [];

    const selects = host.querySelectorAll("select.day-shift");
    console.log("[collect] found day selects:", selects.length);

    const rows = [];
    const start = fromLocalDateString(weekStartISO); // Parse as local date

    selects.forEach(sel => {
      const raw = sel.value ?? sel.options?.[sel.selectedIndex]?.value ?? "";
      const sid = String(raw).trim();
      const empId = sel.getAttribute("data-emp") || sel.dataset.emp;
      const dayIdx = Number(sel.getAttribute("data-day") || sel.dataset.day);

      if (!sid) return; // skip blanks

      // Create the date for this day using LOCAL timezone
      const d = new Date(start);
      d.setDate(start.getDate() + dayIdx);
      const ymd = toLocalDateString(d); // Always local date string

      rows.push({
        employee_id: empId,
        shift_id: sid,
        work_date: ymd // This will be "2025-09-19" if user selected Friday 19th
      });

      console.log(`[collect] Employee ${empId}, Day ${dayIdx} (${ymd}): ${sid}`);
    });

    console.log("[collect] produced", rows.length, "rows");
    return rows;
  };

  // Fix the monthly renderer to parse dates consistently
  const originalRenderMonthly = window.renderMonthlyAssignmentsSafe;
  window.renderMonthlyAssignmentsSafe = async function (sectionId, baseDate) {
    // ... keep all the existing validation code from the original function ...
    const host = document.getElementById('monthlyAssignmentsTable');
    const loader = document.getElementById('monthly-grid-loader');

    if (!host) {
      console.warn('[MONTHLY] Host element #monthlyAssignmentsTable not found');
      return;
    }

    // Show loader and clear content
    if (loader) loader.style.display = 'block';
    host.innerHTML = '';

    try {
      if (!sectionId || !baseDate) {
        // Keep loader visible, don't show message
        return;
      }

      if (!window.currentTenantId) {
        if (loader) loader.style.display = 'none';
        host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">Please sign in first</div>';
        return;
      }

      if (!window.sb) {
        if (loader) loader.style.display = 'none';
        host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">Database connection not available</div>';
        return;
      }

      console.log('[MONTHLY] Rendering for section:', sectionId, 'month:', baseDate.toISOString().slice(0, 10));

      const year = baseDate.getUTCFullYear();
      const month = baseDate.getUTCMonth();
      const m1 = month + 1; // 1-based month

      // Get all weeks for this month to determine actual date range
      const weeks = (typeof getWeeksOfMonth === 'function') ? getWeeksOfMonth(year, m1) : [];

      // Find the actual start and end dates across all weeks
      let actualStartDate = null;
      let actualEndDate = null;
      const allDates = [];

      weeks.forEach(week => {
        week.days.forEach(day => {
          const dateObj = new Date(day.y, day.m1 - 1, day.d);
          allDates.push({ date: dateObj, y: day.y, m1: day.m1, d: day.d });
          if (!actualStartDate || dateObj < actualStartDate) {
            actualStartDate = dateObj;
          }
          if (!actualEndDate || dateObj > actualEndDate) {
            actualEndDate = dateObj;
          }
        });
      });

      // Fallback to calendar month if getWeeksOfMonth not available
      if (!actualStartDate || !actualEndDate) {
        actualStartDate = new Date(year, month, 1);
        actualEndDate = new Date(year, month + 1, 0);
      }

      // Calculate date range for fetching assignments
      const monthStart = new Date(Date.UTC(actualStartDate.getFullYear(), actualStartDate.getMonth(), actualStartDate.getDate()));
      const nextMonth = new Date(Date.UTC(actualEndDate.getFullYear(), actualEndDate.getMonth(), actualEndDate.getDate() + 1));

      console.log('[MONTHLY] Date range:', monthStart.toISOString().slice(0, 10), 'to', nextMonth.toISOString().slice(0, 10));

      // Handle section ID lookup (same as before)
      let actualSectionId = sectionId;
      if (!sectionId.match(/^[0-9a-f-]{36}$/i)) {
        const { data: sectionData, error: sectionError } = await window.sb
          .from('sections')
          .select('id')
          .eq('tenant_id', window.currentTenantId)
          .eq('section_code', sectionId)
          .maybeSingle();

        if (sectionError) {
          console.error('[MONTHLY] Section lookup error:', sectionError);
          if (loader) loader.style.display = 'none';
          host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">Error loading section data</div>';
          return;
        }

        if (!sectionData) {
          if (loader) loader.style.display = 'none';
          host.innerHTML = '<div style="padding:20px;text-align:center;color:#9fb0c9;">Section not found</div>';
          return;
        }

        actualSectionId = sectionData.id;
      }

      // Get employees and shifts (same as before)
      const { data: employees, error: empErr } = await window.sb
        .from('employees')
        .select('id, full_name, employee_code')
        .eq('tenant_id', window.currentTenantId)
        .eq('section_id', actualSectionId)
        .order('full_name');

      if (empErr) {
        console.error('[MONTHLY] Employees error:', empErr);
        if (loader) loader.style.display = 'none';
        host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">Error loading employees</div>';
        return;
      }

      const { data: shifts, error: shiftErr } = await window.sb
        .from('shifts')
        .select('id, shift_code, from_time, to_time')
        .eq('tenant_id', window.currentTenantId)
        .eq('section_id', actualSectionId)
        .eq('is_active', true);

      if (shiftErr) {
        console.error('[MONTHLY] Shifts error:', shiftErr);
        if (loader) loader.style.display = 'none';
        host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">Error loading shifts</div>';
        return;
      }

      const shiftsById = new Map((shifts || []).map(s => [s.id, s]));

      const { data: rows, error: rowErr } = await window.sb
        .from('shift_assignments')
        .select('employee_id, shift_id, work_date')
        .eq('tenant_id', window.currentTenantId)
        .eq('section_id', actualSectionId)
        .gte('work_date', monthStart.toISOString().slice(0, 10))
        .lt('work_date', nextMonth.toISOString().slice(0, 10));

      if (rowErr) {
        console.error('[MONTHLY] Assignments error:', rowErr);
      }

      // Build assignment grid indexed by date string (YYYY-MM-DD)
      const grid = new Map();
      (rows || []).forEach(r => {
        const dateKey = r.work_date; // Format: YYYY-MM-DD

        if (!grid.has(r.employee_id)) grid.set(r.employee_id, new Map());
        const shift = shiftsById.get(r.shift_id);
        grid.get(r.employee_id).set(dateKey, shift?.shift_code || '-');

        // Debug logging
        console.log(`[MONTHLY] Assignment: ${r.work_date} -> (${shift?.shift_code || 'no shift'})`);
      });

      // Build table headers with actual dates from allDates
      const thDays = allDates.map(dateInfo => {
        const label = `${dateInfo.m1}/${dateInfo.d}`;
        const isCurrentMonth = dateInfo.m1 === m1;
        const style = isCurrentMonth ? '' : ' style="opacity:0.5"';
        return `<th${style}>${label}</th>`;
      }).join('');
      const head = `<thead><tr><th>Employee</th>${thDays}</tr></thead>`;

      let bodyRows = '';
      if (!employees || employees.length === 0) {
        bodyRows = `<tr><td colspan="${allDates.length + 1}" style="text-align:center;color:#9fb0c9;padding:20px">No employees found in this section</td></tr>`;
      } else {
        bodyRows = employees.map(e => {
          const rowMap = grid.get(e.id) || new Map();
          const tds = allDates.map(dateInfo => {
            // Format date as YYYY-MM-DD for lookup
            const dateKey = `${dateInfo.y}-${String(dateInfo.m1).padStart(2, '0')}-${String(dateInfo.d).padStart(2, '0')}`;
            const val = rowMap.get(dateKey) || '';
            const isCurrentMonth = dateInfo.m1 === m1;
            const style = isCurrentMonth ? 'text-align:center' : 'text-align:center;opacity:0.5;background:rgba(255,255,255,0.02)';
            return `<td style="${style}">${val}</td>`;
          }).join('');
          const label = `${e.full_name}${e.employee_code ? ' (' + e.employee_code + ')' : ''}`;
          return `<tr><td style="font-weight:600">${label}</td>${tds}</tr>`;
        }).join('');
      }

      const tableHTML = `
        <div style="overflow-x:auto; border:1px solid rgba(255,255,255,0.12); border-radius:12px;">
          <table class="monthly-board" style="width:100%; border-collapse:collapse; font-size:13px;">
            ${head}
            <tbody>${bodyRows}</tbody>
          </table>
        </div>
      `;

      host.innerHTML = tableHTML;

      // Hide loader after rendering
      const loader = document.getElementById('monthly-grid-loader');
      if (loader) {
        loader.style.display = 'none';
        console.log('[MONTHLY-LOADER] Loader hidden after render');
      }

      console.log('[MONTHLY] Successfully rendered', employees.length, 'employees for', allDates.length, 'days');

    } catch (error) {
      console.error('[MONTHLY] Unexpected error:', error);
      const loader = document.getElementById('monthly-grid-loader');
      if (loader) loader.style.display = 'none';
      host.innerHTML = '<div style="padding:20px;text-align:center;color:#ff7b7b;">An error occurred while loading the monthly view</div>';
    }
  };

  // Update the reference
  window.renderMonthlyAssignments = window.renderMonthlyAssignmentsSafe;

  console.log('[DATE-FIX] Date handling fix applied');
})();

// Add these helper functions to your app.js

// Generate a secure temporary password
function generateTempPassword() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let password = '';
  for (let i = 0; i < 12; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
}

// Create Supabase Auth user and send email
async function createSectionMasterUser(employeeData, sectionData) {
  try {
    console.log('[SECTION-MASTER] Creating user for:', employeeData.email);

    // Generate temporary password
    const tempPassword = generateTempPassword();

    // Create the auth user using Edge Function
    const { data: authResult, error: authError } = await window.sb.functions.invoke('create-section-master', {
      body: {
        email: employeeData.email,
        full_name: employeeData.full_name,
        employee_code: employeeData.employee_code,
        temp_password: tempPassword,
        tenant_id: window.currentTenantId
      }
    });

    if (authError) {
      console.error('[SECTION-MASTER] Auth user creation failed:', authError);
      throw new Error(`Failed to create login account: ${authError.message}`);
    }

    if (!authResult.success) {
      throw new Error(`Failed to create login account: ${authResult.error || 'Unknown error'}`);
    }

    console.log('[SECTION-MASTER] Auth user created:', authResult.user_id);

    // Send welcome email with credentials using Resend
    await sendSectionMasterWelcomeEmail(employeeData, sectionData, tempPassword);

    return {
      success: true,
      tempPassword,
      userId: authResult.user_id
    };

  } catch (error) {
    console.error('[SECTION-MASTER] User creation failed:', error);
    throw error;
  }
}

// Send welcome email (you'll need to implement this based on your email service)

// Simple version: Just show credentials for manual sharing
async function sendSectionMasterWelcomeEmail(employeeData, sectionData, tempPassword) {
  try {
    console.log('[EMAIL] Sending welcome email via Resend to:', employeeData.email);

    const { data: emailResult, error: emailError } = await window.sb.functions.invoke('send-section-master-email', {
      body: {
        to: employeeData.email,
        employee_name: employeeData.full_name,
        employee_code: employeeData.employee_code,
        section_name: sectionData.section_name || sectionData.section_code,
        section_code: sectionData.section_code,
        email: employeeData.email,
        temp_password: tempPassword,
        login_url: window.location.origin + '/login.html'
      }
    });

    if (emailError) {
      console.error('[EMAIL] Resend function failed:', emailError);
      throw new Error(`Email sending failed: ${emailError.message}`);
    }

    if (!emailResult.success) {
      throw new Error(`Email sending failed: ${emailResult.error || 'Unknown error'}`);
    }

    console.log('[EMAIL] Welcome email sent successfully via Resend, ID:', emailResult.email_id);

  } catch (error) {
    console.error('[EMAIL] Failed to send welcome email:', error);
    throw error;
  }
}

// Improved Section Master form handler with comprehensive duplicate checking
// Find this section in your app.js and replace it
// Section Masters form handler - REPLACE the existing one
// Updated Section Masters form handler - ADD this to your app.js
// document.getElementById("formCreateSectionMaster")?.addEventListener("submit", async (e) => {
//   e.preventDefault();

//   try {
//     const section_id = document.getElementById("sm_section_id")?.value;
//     const employee_id = document.getElementById("sm_employee_id")?.value;

//     if (!section_id) return alert("Please select a Section");
//     if (!employee_id) return alert("Please select an Employee");

//     console.log('[SECTION-MASTER] Starting process for:', { section_id, employee_id });

//     // First, get employee details
//     const { data: employee, error: empError } = await sb
//       .from("employees")
//       .select("email, full_name, employee_code")
//       .eq("id", employee_id)
//       .single();

//     if (empError) {
//       console.error('[SECTION-MASTER] Employee fetch error:', empError);
//       throw new Error(`Failed to get employee details: ${empError.message}`);
//     }

//     if (!employee.email) {
//       return alert("Employee must have an email address to create login credentials.");
//     }

//     console.log('[SECTION-MASTER] Found employee:', employee);

//     // Check if section master assignment already exists
//     const { data: existing, error: checkError } = await sb
//       .from("section_masters")
//       .select("*")
//       .eq("tenant_id", window.currentTenantId)
//       .eq("section_id", section_id)
//       .eq("employee_id", employee_id)
//       .maybeSingle();

//     if (checkError && checkError.code !== 'PGRST116') {
//       console.error('[SECTION-MASTER] Check error:', checkError);
//       throw checkError;
//     }

//     let shouldCreateAssignment = true;

//     if (existing) {
//       console.log('[SECTION-MASTER] Assignment already exists');
//       const choice = confirm(
//         `${employee.full_name} is already assigned as section master for this section.\n\n` +
//         `Choose OK to regenerate their login credentials and send a new email, or Cancel to stop.`
//       );

//       if (!choice) return;

//       shouldCreateAssignment = false; // Don't create duplicate assignment
//       console.log('[SECTION-MASTER] User chose to regenerate credentials for existing assignment');
//     }

//     // Create section master assignment if needed
//     if (shouldCreateAssignment) {
//       console.log('[SECTION-MASTER] Creating new section master assignment');
//       const { error: assignError } = await sb
//         .from("section_masters")
//         .insert({
//           tenant_id: window.currentTenantId,
//           section_id: section_id,
//           employee_id: employee_id
//         });

//       if (assignError) {
//         if (assignError.code === '23505') {
//           // Assignment was created between our check and now
//           console.log('[SECTION-MASTER] Assignment created concurrently, continuing with user creation');
//         } else {
//           console.error('[SECTION-MASTER] Assignment creation error:', assignError);
//           throw new Error(`Failed to create section master assignment: ${assignError.message}`);
//         }
//       } else {
//         console.log('[SECTION-MASTER] Section master assignment created successfully');
//       }
//     }

//     // Create or update user account with email
//     console.log('[SECTION-MASTER] Creating user for:', employee.email);
//     const { data: authResult, error: authError } = await sb.functions.invoke("create-section-master", {
//       body: {
//         email: employee.email,
//         full_name: employee.full_name,
//         employee_code: employee.employee_code,
//         tenant_id: window.currentTenantId,
//         regenerate_password: !shouldCreateAssignment, // true if updating existing
//         send_email: true // Enable email sending
//       }
//     });

//     if (authError) {
//       console.error('[SECTION-MASTER] Auth user creation failed:', authError);
//       throw new Error(`Failed to create login account: ${authError.message}`);
//     }

//     if (!authResult || !authResult.success) {
//       console.error('[SECTION-MASTER] Auth result invalid:', authResult);
//       throw new Error(`Failed to create login account: ${authResult?.error || 'Unknown error'}`);
//     }

//     // Success message with email status
//     const action = authResult.is_new_user ? 'created' : 'updated';
//     let message = `Section master ${action} successfully!\n\n` +
//       `Employee: ${employee.full_name}\n` +
//       `Email: ${employee.email}\n`;

//     if (authResult.email_sent) {
//       message += `\nâœ… Password reset email sent successfully!\n` +
//         `The employee will receive an email with instructions to set their password.\n\n` +
//         `Backup temporary password: ${authResult.temp_password}`;
//     } else {
//       message += `\nâš ï¸ Email sending failed: ${authResult.email_error || 'Unknown error'}\n` +
//         `Temporary password: ${authResult.temp_password}\n\n` +
//         `Please share these credentials manually with the employee.`;
//     }

//     alert(message);

//     // Refresh the section masters list
//     document.getElementById("btnListSectionMasters")?.click();

//   } catch (err) {
//     console.error("[SECTION-MASTER] Creation failed:", err);
//     alert("Failed to create section master: " + (err.message || err));
//   }
// });

// document.getElementById('formCreateEmployeeAdmin')?.addEventListener('submit', async (e) => {
//   e.preventDefault();

//   console.log('[EMPLOYEE-CREATE] Form submission started...');

//   try {
//     // Collect all form values
//     const formData = {
//       employee_code: document.getElementById('emp_code_admin')?.value?.trim() || null,
//       full_name: document.getElementById('emp_full_name_admin')?.value?.trim(),
//       email: document.getElementById('emp_email_admin')?.value?.trim() || null,
//       store_id: document.getElementById('emp_store_id_admin')?.value?.trim(), // This should be UUID
//       section_id: document.getElementById('emp_section_id_admin')?.value?.trim(), // This should be UUID
//       status: document.getElementById('emp_status_admin')?.value || 'ACTIVE',
//       last_working_date: document.getElementById('emp_lwd_admin')?.value || null,
//       // Additional fields
//       date_of_joining: document.getElementById('emp_doj')?.value || null,
//       fathers_husbands_name: document.getElementById('emp_fh_name')?.value?.trim() || null,
//       gender: document.getElementById('emp_gender')?.value?.trim() || null,
//       date_of_birth: document.getElementById('emp_dob')?.value || null,
//       pan: document.getElementById('emp_pan')?.value?.trim() || null,
//       resignation_date: document.getElementById('emp_resignation_date')?.value || null,
//       confirmation_date: document.getElementById('emp_confirmation_date')?.value || null,
//       probation_period: document.getElementById('emp_probation_period')?.value?.trim() || null,
//       address: document.getElementById('emp_address')?.value?.trim() || null,
//       city: document.getElementById('emp_city')?.value?.trim() || null,
//       pin: document.getElementById('emp_pin')?.value?.trim() || null,
//       district: document.getElementById('emp_district')?.value?.trim() || null,
//       state: document.getElementById('emp_state')?.value?.trim() || null,
//       std_code: document.getElementById('emp_std_code')?.value?.trim() || null,
//       mobile: document.getElementById('emp_mobile')?.value?.trim() || null,
//       marital_status: document.getElementById('emp_marital_status')?.value?.trim() || null,
//       uan: document.getElementById('emp_uan')?.value?.trim() || null,
//       esi_no: document.getElementById('emp_esi_no')?.value?.trim() || null,
//       pf_no: document.getElementById('emp_pf_no')?.value?.trim() || null,
//       bank_name: document.getElementById('emp_bank_name')?.value?.trim() || null,
//       ifsc: document.getElementById('emp_ifsc')?.value?.trim() || null,
//       account_number: document.getElementById('emp_account_number')?.value?.trim() || null,
//       name_as_per_bank: document.getElementById('emp_name_as_bank')?.value?.trim() || null,
//       work_location: document.getElementById('emp_work_location')?.value?.trim() || null,
//       religion: document.getElementById('emp_religion')?.value?.trim() || null,
//       aadhar_number: document.getElementById('emp_aadhar')?.value?.trim() || null,
//       name_as_per_aadhar: document.getElementById('emp_name_as_aadhar')?.value?.trim() || null,
//       store_address: document.getElementById('emp_store_address')?.value?.trim() || null,
//       category: document.getElementById('emp_category')?.value?.trim() || null,
//       designation: document.getElementById('emp_designation')?.value?.trim() || null,
//       department: document.getElementById('emp_department')?.value?.trim() || null,
//       pay_scale: document.getElementById('emp_pay_scale')?.value?.trim() || null,
//       shift_code: document.getElementById('emp_shift_code')?.value?.trim() || null,
//       payment_mode: document.getElementById('emp_payment_mode')?.value?.trim() || null
//     };

//     // Debug: Check critical UUID fields
//     console.log('[EMPLOYEE-CREATE] Critical UUID values:');
//     console.log('  store_id:', formData.store_id, '(length:', formData.store_id?.length, ')');
//     console.log('  section_id:', formData.section_id, '(length:', formData.section_id?.length, ')');

//     // Validate UUID format
//     const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

//     if (formData.store_id && !uuidRegex.test(formData.store_id)) {
//       console.error('[EMPLOYEE-CREATE] âŒ store_id is not a valid UUID:', formData.store_id);
//       throw new Error(`Invalid store selection. Expected UUID but got: "${formData.store_id}". Please refresh and try again.`);
//     }

//     if (formData.section_id && !uuidRegex.test(formData.section_id)) {
//       console.error('[EMPLOYEE-CREATE] âŒ section_id is not a valid UUID:', formData.section_id);
//       throw new Error(`Invalid section selection. Expected UUID but got: "${formData.section_id}". Please refresh and try again.`);
//     }

//     // Required field validation
//     if (!formData.store_id) {
//       return alert('Please select a Store for the employee.');
//     }
//     if (!formData.section_id) {
//       return alert('Please select a Section for the employee.');
//     }
//     if (!formData.full_name) {
//       return alert('Please enter the employee\'s full name.');
//     }

//     console.log('[EMPLOYEE-CREATE] âœ… UUID validation passed. Submitting to database...');
//     console.log('[EMPLOYEE-CREATE] Full form data:', formData);

//     // Prepare data for database (only include non-null values)
//     const dbData = {
//       tenant_id: window.currentTenantId,
//       ...formData
//     };

//     // Remove null/undefined values to avoid issues
//     Object.keys(dbData).forEach(key => {
//       if (dbData[key] === null || dbData[key] === undefined || dbData[key] === '') {
//         delete dbData[key];
//       }
//     });

//     console.log('[EMPLOYEE-CREATE] Data being sent to database:', dbData);

//     // Insert into database
//     const { error } = await window.sb
//       .from('employees')
//       .insert(dbData);

//     if (error) {
//       console.error('[EMPLOYEE-CREATE] Database error:', error);
//       throw error;
//     }

//     console.log('[EMPLOYEE-CREATE] âœ… Employee created successfully');
//     alert('Employee created successfully!');

//     // Refresh the employee list
//     document.getElementById('btnListEmployees')?.click();

//     // Reset form
//     e.target.reset();

//   } catch (error) {
//     console.error('[EMPLOYEE-CREATE] Creation failed:', error);

//     let errorMessage = `âŒ Failed to create employee: ${error.message}`;

//     if (error.message.includes('uuid') || error.message.includes('UUID')) {
//       errorMessage += '\n\nðŸ’¡ This looks like a dropdown selection issue. Please:\n1. Refresh the page\n2. Make sure you select both Store and Section from the dropdowns\n3. Try again';
//     }

//     alert(errorMessage);
//   }
// });

// Add this section master form handler to your app.js
// This replaces the commented out version

// Add this section master form handler to your app.js
// This replaces the commented out version

// Add this section master form handler to your app.js
// This replaces the commented out version

// Add this section master form handler to your app.js
// This replaces the commented out version

document.getElementById("formCreateSectionMaster")?.addEventListener("submit", async (e) => {
  e.preventDefault();

  const submitBtn = e.target.querySelector('button[type="submit"]');
  const originalText = submitBtn ? submitBtn.textContent : 'Submit';

  try {
    const section_id = document.getElementById("sm_section_id")?.value;
    const employee_id = document.getElementById("sm_employee_id")?.value;

    if (!section_id) return alert("Please select a Section");
    if (!employee_id) return alert("Please select an Employee");

    console.log('[SECTION-MASTER] Starting process for:', { section_id, employee_id });

    // Show loading state
    if (submitBtn) {
      submitBtn.textContent = 'Creating...';
      submitBtn.disabled = true;
    }

    // First, get employee details
    const { data: employee, error: empError } = await window.sb
      .from("employees")
      .select("email, full_name, employee_code")
      .eq("id", employee_id)
      .single();

    if (empError) {
      console.error('[SECTION-MASTER] Employee fetch error:', empError);
      throw new Error(`Failed to get employee details: ${empError.message}`);
    }

    if (!employee.email) {
      throw new Error("Employee must have an email address to create login credentials.");
    }

    console.log('[SECTION-MASTER] Found employee:', employee);

    // Check if section master assignment already exists
    const { data: existing, error: checkError } = await window.sb
      .from("section_masters")
      .select("*")
      .eq("tenant_id", window.currentTenantId)
      .eq("section_id", section_id)
      .eq("employee_id", employee_id)
      .maybeSingle();

    if (checkError && checkError.code !== 'PGRST116') {
      console.error('[SECTION-MASTER] Check error:', checkError);
      throw checkError;
    }

    let shouldCreateAssignment = true;

    if (existing) {
      console.log('[SECTION-MASTER] Assignment already exists');
      const choice = confirm(
        `${employee.full_name} is already assigned as section master for this section.\n\n` +
        `Choose OK to regenerate their login credentials and send a new email, or Cancel to stop.`
      );

      if (!choice) {
        return; // User cancelled
      }

      shouldCreateAssignment = false; // Don't create duplicate assignment
      console.log('[SECTION-MASTER] User chose to regenerate credentials for existing assignment');
    }

    // Create section master assignment if needed
    if (shouldCreateAssignment) {
      console.log('[SECTION-MASTER] Creating new section master assignment');
      const { error: assignError } = await window.sb
        .from("section_masters")
        .insert({
          tenant_id: window.currentTenantId,
          section_id: section_id,
          employee_id: employee_id,
          created_by: window.currentUserId
        });

      if (assignError) {
        if (assignError.code === '23505') {
          // Assignment was created between our check and now
          console.log('[SECTION-MASTER] Assignment created concurrently, continuing with user creation');
        } else {
          console.error('[SECTION-MASTER] Assignment creation error:', assignError);
          throw new Error(`Failed to create section master assignment: ${assignError.message}`);
        }
      } else {
        console.log('[SECTION-MASTER] Section master assignment created successfully');
      }
    }

    // Create or update user account with email via Edge Function
    console.log('[SECTION-MASTER] Creating user account and sending email...');
    const { data: authResult, error: authError } = await window.sb.functions.invoke("create-section-master", {
      body: {
        email: employee.email,
        full_name: employee.full_name,
        employee_code: employee.employee_code,
        tenant_id: window.currentTenantId,
        regenerate_password: !shouldCreateAssignment, // true if updating existing
        send_email: true // Enable email sending
      }
    });

    if (authError) {
      console.error('[SECTION-MASTER] Auth user creation failed:', authError);
      throw new Error(`Failed to create login account: ${authError.message}`);
    }

    // Check if the function returned an error (even with 200 status)
    if (!authResult.success) {
      console.error('[SECTION-MASTER] Function returned error:', authResult);
      throw new Error(`Failed to create login account: ${authResult.error || 'Unknown error'}`);
    }

    // Success message with email status
    const action = authResult.is_new_user ? 'created' : 'updated';
    let message = `Section master ${action} successfully!\n\n` +
      `Employee: ${employee.full_name}\n` +
      `Email: ${employee.email}\n`;

    if (authResult.email_sent) {
      message += `\nâœ… Welcome email sent successfully!\n` +
        `The employee will receive an email with their login credentials.\n\n` +
        `Backup temporary password: ${authResult.temp_password}\n\n` +
        `ðŸ’¡ The employee will be required to change this password on first login.`;
    } else {
      message += `\nâš ï¸ Email sending failed: ${authResult.email_error || 'Unknown error'}\n` +
        `Temporary password: ${authResult.temp_password}\n\n` +
        `Please share these credentials manually with the employee.\n` +
        `ðŸ’¡ They will be required to change this password on first login.`;
    }

    alert(message);

    // Refresh the section masters list
    document.getElementById("btnListSectionMasters")?.click();

    // Reset form
    e.target.reset();

  } catch (err) {
    console.error("[SECTION-MASTER] Creation failed:", err);
    alert("Failed to create section master: " + (err.message || err));
  } finally {
    // Restore button state
    if (submitBtn) {
      submitBtn.textContent = originalText;
      submitBtn.disabled = false;
    }
  }
});

// Ensure navigation is updated when any page loads
document.addEventListener('DOMContentLoaded', () => {
  // Small delay to ensure role is hydrated
  setTimeout(() => {
    updateNavigationForRole();
  }, 100);
});

// Also update navigation when the window regains focus
// (in case role changed in another tab)
window.addEventListener('focus', () => {
  if (window.currentRole) {
    updateNavigationForRole();
  }
});
(function () {
  // Hide restricted links immediately
  const adminLink = document.querySelector('nav a[href="admin.html"]');
  const sectionLink = document.querySelector('nav a[href="section.html"]');

  if (adminLink) adminLink.style.display = 'none';
  if (sectionLink) sectionLink.style.display = 'none';

  // Update navigation as soon as possible
  updateNavigationForRole();

  // Also update on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateNavigationForRole);
  } else {
    updateNavigationForRole();
  }

  // Update when window gains focus (if role changed in another tab)
  window.addEventListener('focus', () => {
    if (window.currentRole !== undefined) {
      updateNavigationForRole();
    }
  });
})();

// Add this function to your app.js to fix encoding issues
function fixEncodingIssues() {
  // Find and replace common encoding issues throughout the page
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    null,
    false
  );

  const textNodes = [];
  let node;
  while (node = walker.nextNode()) {
    textNodes.push(node);
  }

  textNodes.forEach(textNode => {
    let text = textNode.textContent;
    if (text.includes('Ã¢â‚¬"')) {
      // Replace corrupted em dash
      text = text.replace(/Ã¢â‚¬"/g, '-');
      // Replace other common encoding issues
      text = text.replace(/Ã¢â‚¬â„¢/g, "'"); // Curly apostrophe
      text = text.replace(/Ã¢â‚¬Å“/g, '"'); // Left double quote
      text = text.replace(/Ã¢â‚¬ï¿½/g, '"'); // Right double quote
      text = text.replace(/Ã‚Â© /g, 'Â© '); // Copyright with extra space
      text = text.replace(/Ã‚ /g, ' '); // Non-breaking space issues

      textNode.textContent = text;
    }
  });
}

// Run on page load
document.addEventListener('DOMContentLoaded', fixEncodingIssues);

// Also run after dynamic content is added
const observer = new MutationObserver((mutations) => {
  mutations.forEach((mutation) => {
    if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
      setTimeout(fixEncodingIssues, 100);
    }
  });
});

observer.observe(document.body, {
  childList: true,
  subtree: true
});