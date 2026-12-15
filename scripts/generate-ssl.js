#!/usr/bin/env node
/**
 * Generates a self-signed SSL certificate + key for local development.
 * Produces:
 *   ssl/localhost.key
 *   ssl/localhost.crt
 *
 * Matches config:
 *   "ssl": true,
 *   "sslKey": "ssl/localhost.key",
 *   "sslCert": "ssl/localhost.crt"
 *
 * Requires the `openssl` CLI. On Windows it falls back to the copy bundled
 * with Git for Windows if openssl is not on PATH.
 * Usage: node generate-ssl.js
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');

const SSL_DIR = path.join(process.cwd(), 'ssl');
const KEY_PATH = path.join(SSL_DIR, 'localhost.key');
const CERT_PATH = path.join(SSL_DIR, 'localhost.crt');
const DAYS_VALID = 825; // max Chrome/Safari will accept for self-signed certs

let OPENSSL = 'openssl';

function works(bin) {
    try {
        execSync(`"${bin}" version`, { stdio: 'ignore' });
        return true;
    } catch (err) {
        return false;
    }
}

// Common Windows install locations; Git for Windows bundles openssl.exe
function windowsCandidates() {
    const roots = [
        process.env.ProgramFiles,
        process.env['ProgramFiles(x86)'],
        process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'),
        path.join(os.homedir(), 'AppData', 'Local', 'Programs'),
    ].filter(Boolean);

    const suffixes = [
        path.join('Git', 'mingw64', 'bin', 'openssl.exe'),
        path.join('Git', 'usr', 'bin', 'openssl.exe'),
        path.join('OpenSSL-Win64', 'bin', 'openssl.exe'),
    ];

    return roots.reduce((acc, root) => acc.concat(suffixes.map((sfx) => path.join(root, sfx))), []);
}

function checkOpenSSL() {
    if (works(OPENSSL)) return;

    if (process.platform === 'win32') {
        const found = windowsCandidates().find((bin) => fs.existsSync(bin) && works(bin));
        if (found) {
            OPENSSL = found;
            console.log(`openssl not on PATH; using ${found}`);
            return;
        }
    }

    console.error('Error: openssl is not installed or not on PATH.');
    console.error('  macOS:   brew install openssl');
    console.error('  Ubuntu:  sudo apt-get install openssl');
    console.error(
        '  Windows: install Git for Windows, or https://slproweb.com/products/Win32OpenSSL.html',
    );
    process.exit(1);
}

function ensureSslDir() {
    if (!fs.existsSync(SSL_DIR)) {
        fs.mkdirSync(SSL_DIR, { recursive: true });
        console.log(`Created directory: ${SSL_DIR}`);
    }
}

function generateCert() {
    if (fs.existsSync(KEY_PATH) && fs.existsSync(CERT_PATH)) {
        console.log('SSL key/cert already exist:');
        console.log(`  ${KEY_PATH}`);
        console.log(`  ${CERT_PATH}`);
        console.log('Delete them first if you want to regenerate.');
        return;
    }

    const subj = '/C=US/ST=Local/L=Local/O=Dev/OU=Dev/CN=localhost'; // Config with SAN so Chrome/modern browsers accept it as "localhost"

    const opensslConfig = `
[req]
distinguished_name = req_distinguished_name
x509_extensions = v3_req
prompt = no

[req_distinguished_name]
CN = localhost

[v3_req]
subjectAltName = @alt_names
keyUsage = digitalSignature, dataEncipherment
extendedKeyUsage = serverAuth

[alt_names]
DNS.1 = localhost
IP.1 = 127.0.0.1
`.trim();

    const configPath = path.join(SSL_DIR, 'openssl.cnf');
    fs.writeFileSync(configPath, opensslConfig);

    const cmd = [
        `"${OPENSSL}" req -x509 -nodes`,
        `-days ${DAYS_VALID}`,
        '-newkey rsa:2048',
        `-keyout "${KEY_PATH}"`,
        `-out "${CERT_PATH}"`,
        `-subj "${subj}"`,
        `-config "${configPath}"`,
        `-extensions v3_req`,
    ].join(' ');

    execSync(cmd, { stdio: 'inherit' });

    fs.unlinkSync(configPath);

    console.log('\nSSL certificate generated successfully:');
    console.log(`  Key:  ${KEY_PATH}`);
    console.log(`  Cert: ${CERT_PATH}`);
    console.log(`  Valid for: ${DAYS_VALID} days`);
    console.log('\nNote: this is self-signed, so browsers will show a trust warning');
    console.log('until you add the cert to your system/browser trust store.');
}

checkOpenSSL();
ensureSslDir();
generateCert();
