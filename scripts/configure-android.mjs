import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve(process.cwd(), 'android/app/src/main/AndroidManifest.xml');

if (!fs.existsSync(manifestPath)) {
  console.error(`AndroidManifest.xml not found at ${manifestPath}`);
  process.exit(1);
}

let xml = fs.readFileSync(manifestPath, 'utf8');

const AUTH_SCHEME = 'com.programledger.app';
const AUTH_HOST = 'auth-callback';

if (!xml.includes(`android:scheme="${AUTH_SCHEME}"`)) {
  const intentFilter = `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="${AUTH_SCHEME}" android:host="${AUTH_HOST}" />
            </intent-filter>
`;

  const mainActivityClose = xml.indexOf('</activity>');
  if (mainActivityClose === -1) {
    console.error('Could not find closing </activity> tag in AndroidManifest.xml');
    process.exit(1);
  }
  xml = xml.slice(0, mainActivityClose) + intentFilter + xml.slice(mainActivityClose);
}

if (!xml.includes('android:launchMode=')) {
  xml = xml.replace(
    /(<activity\b[^>]*android:name="\.MainActivity")/,
    '$1\n            android:launchMode="singleTask"',
  );
}

fs.writeFileSync(manifestPath, xml, 'utf8');
console.log(`Configured Android deep link (${AUTH_SCHEME}://${AUTH_HOST}) in AndroidManifest.xml`);
