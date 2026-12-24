import { ACCOUNT, ENDPOINT, HOSTNAME, REGION, S3_ENDPOINT } from './emulator.ts';

/** Anything of the developer's that could steer an AWS SDK or CDK towards real AWS. */
const AWS_VARIABLE = /^(AWS_|CDK_DEFAULT_)/;

function changes(parent: NodeJS.ProcessEnv): { unset: string[]; set: Record<string, string> } {
  const noProxy = [parent.NO_PROXY || parent.no_proxy, 'localhost', '127.0.0.1', `.${HOSTNAME}`]
    .filter(Boolean)
    .join(',');
  const set: Record<string, string> = {
    AWS_CONFIG_FILE: '/dev/null',
    AWS_SHARED_CREDENTIALS_FILE: '/dev/null',
    AWS_ACCESS_KEY_ID: 'test',
    AWS_SECRET_ACCESS_KEY: 'test',
    AWS_REGION: REGION,
    AWS_DEFAULT_REGION: REGION,
    AWS_ENDPOINT_URL: ENDPOINT,
    AWS_ENDPOINT_URL_S3: S3_ENDPOINT,
    AWS_EC2_METADATA_DISABLED: 'true',
    CDK_DEFAULT_ACCOUNT: ACCOUNT,
    CDK_DEFAULT_REGION: REGION,
    NO_PROXY: noProxy,
    no_proxy: noProxy,
  };
  const unset = Object.keys(parent).filter((name) => AWS_VARIABLE.test(name) && !(name in set));
  return { unset: unset.sort(), set };
}

/** The environment of every process Tether starts that talks to AWS. */
export function childEnv(parent: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const { unset, set } = changes(parent);
  const env = { ...parent, ...set };
  for (const name of unset) delete env[name];
  return env;
}

/** The same changes as `childEnv`, as POSIX shell commands. */
export function shellEnv(parent: NodeJS.ProcessEnv = process.env): string {
  const { unset, set } = changes(parent);
  const quote = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;
  return [
    ...unset.filter((name) => /^\w+$/.test(name)).map((name) => `unset ${name}`),
    ...Object.entries(set).map(([name, value]) => `export ${name}=${quote(value)}`),
  ].join('\n');
}
