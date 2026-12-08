import {
  isPlatformAdminUser,
  isWorkspaceAdminUser,
  resolveApiBaseUrl,
  resolveApiUrl,
} from './api';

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

describe('API URL resolution', () => {
  const productionHost = 'juridence.dennislawgh.com';
  const leakedLoopbackBase = 'https://127.0.0.1:8000/api';

  test('replaces a loopback build setting with the production same-origin proxy', () => {
    expect(resolveApiBaseUrl({
      hostname: productionHost,
      configuredUrl: leakedLoopbackBase,
    })).toBe('/api');
  });

  test.each([
    ['/people/search', '/api/people/search'],
    ['/people/', '/api/people/'],
    ['/change-of-name/', '/api/change-of-name/'],
    ['/correction-of-place-of-birth/', '/api/correction-of-place-of-birth/'],
    ['/correction-of-date-of-birth/', '/api/correction-of-date-of-birth/'],
    ['/marriage-officers/', '/api/marriage-officers/'],
  ])('routes %s through the production API proxy', (endpoint, expected) => {
    expect(resolveApiUrl(endpoint, {
      hostname: productionHost,
      configuredUrl: leakedLoopbackBase,
    })).toBe(expected);
  });

  test('rewrites an absolute loopback endpoint and preserves its query string', () => {
    expect(resolveApiUrl('https://127.0.0.1:8000/api/change-of-name/?page=1&limit=25', {
      hostname: productionHost,
      configuredUrl: leakedLoopbackBase,
    })).toBe('/api/change-of-name/?page=1&limit=25');
  });

  test('keeps the configured API server during local development', () => {
    expect(resolveApiUrl('/change-of-name/', {
      hostname: 'localhost',
      configuredUrl: 'http://localhost:8002/api',
    })).toBe('http://localhost:8002/api/change-of-name/');
  });

  test('preserves an intentional non-loopback API host', () => {
    expect(resolveApiUrl('/change-of-name/', {
      hostname: productionHost,
      configuredUrl: 'https://api.juridence.example/api',
    })).toBe('https://api.juridence.example/api/change-of-name/');
  });
});
