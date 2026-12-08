import { isPlatformAdminUser, isWorkspaceAdminUser } from './api';

describe('administrator scope', () => {
  test('recognises a global administrator as a platform administrator', () => {
    const user = { role: 'admin', is_admin: true, tenant_id: null };

    expect(isPlatformAdminUser(user)).toBe(true);
    expect(isWorkspaceAdminUser(user)).toBe(false);
  });

  test('recognises a tenant-linked administrator as a workspace administrator', () => {
    const user = {
      role: 'admin',
      is_admin: true,
      is_tenant_admin: true,
      tenant_id: 12,
    };

    expect(isWorkspaceAdminUser(user)).toBe(true);
    expect(isPlatformAdminUser(user)).toBe(false);
  });

  test('supports legacy tenant administrators identified by tenancy and role', () => {
    const user = {
      role: 'user',
      user_type: 'administrator',
      tenant_id: 12,
    };

    expect(isWorkspaceAdminUser(user)).toBe(true);
    expect(isPlatformAdminUser(user)).toBe(false);
  });
});
