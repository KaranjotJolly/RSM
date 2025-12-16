-- Migration: Add Audit Logs Table and Audit Tracking Fields
-- Description: Creates audit_logs table for tracking all data changes and adds audit fields to existing tables
-- Date: 2025-11-26

-- ============================================
-- 1. Create audit_logs table
-- ============================================

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    table_name TEXT NOT NULL,
    record_id UUID NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('CREATE', 'UPDATE', 'DELETE', 'RESTORE')),
    old_values JSONB,
    new_values JSONB,
    changed_by UUID NOT NULL,
    changed_at TIMESTAMP NOT NULL DEFAULT NOW(),
    change_description TEXT,
    ip_address INET,
    user_agent TEXT,

    -- Foreign key constraint
    CONSTRAINT fk_audit_logs_tenant
        FOREIGN KEY (tenant_id)
        REFERENCES tenants(id)
        ON DELETE CASCADE
);

-- Add comment to table
COMMENT ON TABLE audit_logs IS 'Tracks all changes to audited tables for compliance and debugging';

-- Add comments to columns
COMMENT ON COLUMN audit_logs.id IS 'Unique identifier for the audit log entry';
COMMENT ON COLUMN audit_logs.tenant_id IS 'Reference to the tenant that owns this audit record';
COMMENT ON COLUMN audit_logs.table_name IS 'Name of the table where the change occurred';
COMMENT ON COLUMN audit_logs.record_id IS 'ID of the record that was changed';
COMMENT ON COLUMN audit_logs.action IS 'Type of action performed: CREATE, UPDATE, DELETE, or RESTORE';
COMMENT ON COLUMN audit_logs.old_values IS 'JSON object containing the old field values before the change';
COMMENT ON COLUMN audit_logs.new_values IS 'JSON object containing the new field values after the change';
COMMENT ON COLUMN audit_logs.changed_by IS 'UUID of the user who made the change';
COMMENT ON COLUMN audit_logs.changed_at IS 'Timestamp when the change occurred';
COMMENT ON COLUMN audit_logs.change_description IS 'Optional human-readable description of the change';
COMMENT ON COLUMN audit_logs.ip_address IS 'IP address of the client that made the change';
COMMENT ON COLUMN audit_logs.user_agent IS 'User agent string of the client that made the change';

-- ============================================
-- 2. Create indexes on audit_logs
-- ============================================

-- Index for filtering by tenant
CREATE INDEX idx_audit_logs_tenant ON audit_logs(tenant_id);

-- Index for filtering by table name
CREATE INDEX idx_audit_logs_table ON audit_logs(table_name);

-- Index for filtering by record ID
CREATE INDEX idx_audit_logs_record ON audit_logs(record_id);

-- Index for sorting by date (descending for recent changes first)
CREATE INDEX idx_audit_logs_date ON audit_logs(changed_at DESC);

-- Index for filtering by user who made the change
CREATE INDEX idx_audit_logs_changed_by ON audit_logs(changed_by);

-- GIN indexes for JSON field searches
CREATE INDEX idx_audit_logs_new_values ON audit_logs USING GIN(new_values);
CREATE INDEX idx_audit_logs_old_values ON audit_logs USING GIN(old_values);

-- Composite index for common query patterns
CREATE INDEX idx_audit_logs_tenant_table_record ON audit_logs(tenant_id, table_name, record_id);
CREATE INDEX idx_audit_logs_tenant_date ON audit_logs(tenant_id, changed_at DESC);

-- ============================================
-- 3. Add audit tracking fields to employees table
-- ============================================

ALTER TABLE employees
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS updated_by UUID,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS deleted_by UUID;

-- Add comments to employees audit columns
COMMENT ON COLUMN employees.updated_at IS 'Timestamp of last update to this record';
COMMENT ON COLUMN employees.updated_by IS 'UUID of user who last updated this record';
COMMENT ON COLUMN employees.deleted_at IS 'Timestamp when this record was soft deleted (NULL if active)';
COMMENT ON COLUMN employees.deleted_by IS 'UUID of user who soft deleted this record';

-- Create index for soft delete queries on employees
CREATE INDEX idx_employees_deleted_at ON employees(deleted_at) WHERE deleted_at IS NOT NULL;

-- ============================================
-- 4. Add audit tracking fields to stores table
-- ============================================

ALTER TABLE stores
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS updated_by UUID,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS deleted_by UUID;

-- Add comments to stores audit columns
COMMENT ON COLUMN stores.updated_at IS 'Timestamp of last update to this record';
COMMENT ON COLUMN stores.updated_by IS 'UUID of user who last updated this record';
COMMENT ON COLUMN stores.deleted_at IS 'Timestamp when this record was soft deleted (NULL if active)';
COMMENT ON COLUMN stores.deleted_by IS 'UUID of user who soft deleted this record';

-- Create index for soft delete queries on stores
CREATE INDEX idx_stores_deleted_at ON stores(deleted_at) WHERE deleted_at IS NOT NULL;

-- ============================================
-- 5. Add audit tracking fields to sections table
-- ============================================

ALTER TABLE sections
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS updated_by UUID,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS deleted_by UUID;

-- Add comments to sections audit columns
COMMENT ON COLUMN sections.updated_at IS 'Timestamp of last update to this record';
COMMENT ON COLUMN sections.updated_by IS 'UUID of user who last updated this record';
COMMENT ON COLUMN sections.deleted_at IS 'Timestamp when this record was soft deleted (NULL if active)';
COMMENT ON COLUMN sections.deleted_by IS 'UUID of user who soft deleted this record';

-- Create index for soft delete queries on sections
CREATE INDEX idx_sections_deleted_at ON sections(deleted_at) WHERE deleted_at IS NOT NULL;

-- ============================================
-- 6. Add audit tracking fields to shifts table
-- ============================================

ALTER TABLE shifts
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS updated_by UUID,
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS deleted_by UUID;

-- Add comments to shifts audit columns
COMMENT ON COLUMN shifts.updated_at IS 'Timestamp of last update to this record';
COMMENT ON COLUMN shifts.updated_by IS 'UUID of user who last updated this record';
COMMENT ON COLUMN shifts.deleted_at IS 'Timestamp when this record was soft deleted (NULL if active)';
COMMENT ON COLUMN shifts.deleted_by IS 'UUID of user who soft deleted this record';

-- Create index for soft delete queries on shifts
CREATE INDEX idx_shifts_deleted_at ON shifts(deleted_at) WHERE deleted_at IS NOT NULL;

-- ============================================
-- Migration Complete
-- ============================================

-- You can verify the migration by running:
-- SELECT table_name, column_name, data_type FROM information_schema.columns WHERE table_name IN ('audit_logs', 'employees', 'stores', 'sections', 'shifts') ORDER BY table_name, ordinal_position;
