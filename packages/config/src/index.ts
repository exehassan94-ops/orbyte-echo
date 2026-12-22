type Environment = Readonly<Record<string, string | undefined>>;

/** Local development and CI only. Never treat this as authorization to seed a database. */
export function validateLocal(env: Environment) {
  function read(name: string, fallback = '') {
    return env['ORBYTE_ECHO_' + name] ?? fallback;
  }

  function reject(name: string): never {
    throw new Error('Invalid local setting ORBYTE_ECHO_' + name);
  }

  const appEnv = read('APP_ENV', 'development');
  if (appEnv !== 'development' && appEnv !== 'test') reject('APP_ENV');
  if (read('PROVIDER_MODE', 'fake') !== 'fake') reject('PROVIDER_MODE');
  for (const flag of ['LIVE_CALLS_ENABLED', 'LIVE_PAYMENTS_ENABLED']) {
    if (read(flag, 'false') !== 'false') reject(flag);
  }

  // Exact local database names also exclude connection options that override the target.
  function database(key: string, expected: string) {
    const value = read(key);
    const match = /^postgres(?:ql)?:\/\/(?:localhost|127\.0\.0\.1)(?::5432)?\/([a-z_]+)$/.exec(
      value,
    );
    if (match?.[1] !== expected) reject(key);
    return value;
  }

  return {
    appEnv,
    providerMode: 'fake',
    liveCalls: false,
    livePayments: false,
    databaseUrl: database('DATABASE_URL', 'orbyte_echo'),
    testDatabaseUrl: database('TEST_DATABASE_URL', 'orbyte_echo_test'),
  } as const;
}
