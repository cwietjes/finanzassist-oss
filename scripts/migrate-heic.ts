
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads');
const DATA_FILE = path.join(process.cwd(), 'data', 'documents.json');

async function migrate() {
    console.log('🚀 Starting HEIC to JPEG migration (using sips)...');

    // 1. Read documents.json
    if (!fs.existsSync(DATA_FILE)) {
        console.error('❌ documents.json not found!');
        return;
    }

    const docs = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    let updatedCount = 0;

    for (const doc of docs) {
        if (doc.fileUrl && doc.fileUrl.toLowerCase().endsWith('.heic')) {
            const oldPath = path.join(process.cwd(), 'public', doc.fileUrl);
            const newFileUrl = doc.fileUrl.replace(/\.heic$/i, '.jpg');
            const newPath = path.join(process.cwd(), 'public', newFileUrl);

            if (fs.existsSync(oldPath)) {
                console.log(`📸 Converting: ${doc.fileUrl} -> ${newFileUrl}`);
                try {
                    // Use macOS native sips tool for perfect HEIC conversion
                    execSync(`sips -s format jpeg "${oldPath}" --out "${newPath}"`, { stdio: 'pipe' });

                    doc.fileUrl = newFileUrl;
                    updatedCount++;
                } catch (err) {
                    console.error(`❌ Failed to convert ${doc.fileUrl}:`, err);
                }
            } else {
                console.warn(`⚠️ File not found on disk: ${doc.fileUrl}`);
            }
        }
    }

    // 2. Save updated documents.json
    if (updatedCount > 0) {
        fs.writeFileSync(DATA_FILE, JSON.stringify(docs, null, 2));
        console.log(`✅ Migration complete! Updated ${updatedCount} entries.`);
    } else {
        console.log('ℹ️ No HEIC entries found or needed update.');
    }
}

migrate().catch(console.error);
