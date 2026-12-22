import { Injectable } from '@nestjs/common';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { mkdir, rm, writeFile } from 'fs/promises';
import { dirname, join } from 'path';

@Injectable()
export class StorageService {
    private readonly client = new S3Client({ forcePathStyle: true, requestChecksumCalculation: 'WHEN_REQUIRED' });

    async upload(key: string, body: Buffer, contentType: string): Promise<string> {
        if (!process.env.S3_BUCKET) {
            const path = join(process.cwd(), 'uploads', key);

            await mkdir(dirname(path), { recursive: true });
            await writeFile(path, body);

            return `${process.env.PUBLIC_URL ?? 'http://localhost:3000'}/uploads/${key}`;
        }

        await this.client.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: body, ContentType: contentType }));

        return `${process.env.S3_PUBLIC_URL}/${key}`;
    }

    async remove(url: string): Promise<void> {
        const key = url.slice(url.indexOf('avatars/'));

        if (!/^avatars\/[\w-]+\.\w+$/.test(key)) return;

        if (!process.env.S3_BUCKET) {
            await rm(join(process.cwd(), 'uploads', key), { force: true });
            return;
        }

        await this.client.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
    }
}
