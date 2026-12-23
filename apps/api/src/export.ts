import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';

const Bucket = 'echo-private-exports';
export async function privateExport(env: NodeJS.ProcessEnv, id: string, members: unknown[]) {
  const secret = env.ORBYTE_ECHO_STORAGE_SECRET;
  if (
    !secret ||
    !/^[a-f0-9]{48}$/.test(secret) ||
    env.ORBYTE_ECHO_STORAGE_ENDPOINT !== 'http://127.0.0.1:9000'
  )
    throw Error('Invalid local storage');
  const client = new S3Client({
    region: 'us-east-1',
    forcePathStyle: true,
    endpoint: env.ORBYTE_ECHO_STORAGE_ENDPOINT,
    credentials: { accessKeyId: 'echo_storage', secretAccessKey: secret },
    maxAttempts: 1,
  });
  const Key = 'workspaces/' + id + '/exports/' + randomUUID() + '.json';
  const options = { abortSignal: AbortSignal.timeout(8000) };
  try {
    try {
      await client.send(new CreateBucketCommand({ Bucket }), options);
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'BucketAlreadyOwnedByYou') throw error;
    }
    const Body = JSON.stringify({ members });
    try {
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key,
          Body,
          ContentType: 'application/json',
          CacheControl: 'no-store',
        }),
        options,
      );
      const object = await client.send(new GetObjectCommand({ Bucket, Key }), options);
      if ((await object.Body?.transformToString()) !== Body)
        throw Error('Export integrity failure');
      return { members };
    } finally {
      await client.send(new DeleteObjectCommand({ Bucket, Key }), {
        abortSignal: AbortSignal.timeout(3000),
      });
    }
  } finally {
    client.destroy();
  }
}
