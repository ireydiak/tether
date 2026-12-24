/** Where the emulator is reached. `localhost.floci.io` resolves to 127.0.0.1 and matches Floci's certificate. */
export const HOSTNAME = 'localhost.floci.io';
export const PORT = 4566;
/** The only address the emulator's ports are published on. */
export const LOOPBACK = '127.0.0.1';
export const ENDPOINT = `http://${HOSTNAME}:${PORT}`;
export const S3_ENDPOINT = `http://s3.${HOSTNAME}:${PORT}`;
export const REGION = 'us-east-1';
export const ACCOUNT = '000000000000';
