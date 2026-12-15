process.env.NODE_ENV = 'development';

const Vite = require('vite');
const ChildProcess = require('child_process');
const Path = require('path');
const Chalk = require('chalk');
const Chokidar = require('chokidar');
const Electron = require('electron');
const compileTs = require('./private/tsc');
const fix_css = require('./fix-css');
fix_css();

const FileSystem = require('fs');
const { EOL } = require('os');

let viteServer = null;
let electronProcess = null;
let electronProcessLocker = false;
let rendererPort = 0;

// Cockpit modules can be installed side by side (e.g. `/houston-common-test`).
// Default is the production path; opt in with `yarn dev --test`,
// `yarn dev --module-suffix=-staging`, or COCKPIT_MODULE_SUFFIX=-test.
function resolveModuleSuffix(argv) {
    const explicit = argv.find(a => a.startsWith('--module-suffix='));
    if (explicit) return explicit.slice('--module-suffix='.length);
    if (argv.includes('--test')) return '-test';
    return process.env.COCKPIT_MODULE_SUFFIX || '';
}

process.env.COCKPIT_MODULE_SUFFIX = resolveModuleSuffix(process.argv.slice(2));

// Server packages below `minVersion` are upgraded in dev as well; pass
// --skip-min-version to leave locally built server modules untouched.
if (process.argv.includes('--skip-min-version')) {
    process.env.SKIP_SERVER_MIN_VERSION = '1';
}

async function startRenderer() {
    viteServer = await Vite.createServer({
        configFile: Path.join(__dirname, '..', 'vite.config.js'),
        mode: 'development',
    });

    return viteServer.listen();
}

async function startElectron() {
    if (electronProcess) { // single instance lock
        return;
    }

    try {
        await compileTs(Path.join(__dirname, '..', 'src', 'main'));
    } catch {
        console.log(Chalk.redBright('Could not start Electron because of the above typescript error(s).'));
        electronProcessLocker = false;
        return;
    }

    const args = [
        "--inspect=9230",
        "--user-data-dir=" + Path.join(__dirname, '..', '.electron-dev-userdata'),
        Path.join(__dirname, '..', 'build', 'main', 'src', 'main', 'main.js'),
    ];
    electronProcess = ChildProcess.spawn(Electron, args, {
        env: {
            ...process.env,
            ELECTRON_RENDERER_PORT: String(rendererPort),
            ELECTRON_USER_DATA_DIR: Path.join(__dirname, '..', '.electron-dev-userdata'),
        }
    });
    electronProcessLocker = false;

    electronProcess.stdout.on('data', data => {
        if (data == EOL) {
            return;
        }

        process.stdout.write(Chalk.blueBright(`[electron] `) + Chalk.white(data.toString()))
    });

    electronProcess.stderr.on('data', data => 
        process.stderr.write(Chalk.blueBright(`[electron] `) + Chalk.white(data.toString()))
    );

    electronProcess.on('exit', () => stop());
}

function restartElectron() {
    if (electronProcess) {
        electronProcess.removeAllListeners('exit');
        electronProcess.kill();
        electronProcess = null;
    }

    if (!electronProcessLocker) {
        electronProcessLocker = true;
        startElectron();
    }
}

function copyStaticFiles() {
    copy('static');
}

/*
The working dir of Electron is build/main instead of src/main because of TS.
tsc does not copy static files, so copy them over manually for dev server.
*/
function copy(path) {
    FileSystem.cpSync(
        Path.join(__dirname, '..', 'src', 'main', path),
        Path.join(__dirname, '..', 'build', 'main', path),
        { recursive: true }
    );
}

function stop() {
    if (electronProcess) {
        electronProcess.removeAllListeners('exit');
        electronProcess.kill();
        electronProcess = null;
    }
    viteServer.close();
    process.exit();
}

process.on('SIGINT', stop);
process.on('SIGTERM', stop);

async function start() {
    console.log(`${Chalk.greenBright('=======================================')}`);
    console.log(`${Chalk.greenBright('Starting Electron + Vite Dev Server...')}`);
    console.log(`${Chalk.greenBright('=======================================')}`);
    console.log(Chalk.cyan(`Cockpit modules: ${process.env.COCKPIT_MODULE_SUFFIX
        ? `"${process.env.COCKPIT_MODULE_SUFFIX}" builds`
        : 'production builds (use --test for -test builds)'}`));
    console.log(Chalk.cyan(`Server min-version gate: ${process.env.SKIP_SERVER_MIN_VERSION === '1'
        ? 'skipped (--skip-min-version)'
        : 'enforced'}`));

    const devServer = await startRenderer();
    rendererPort = devServer.config.server.port;

    copyStaticFiles();
    startElectron();

    const path = Path.join(__dirname, '..', 'src', 'main');
    const watcher = Chokidar.watch(path, {
        cwd: path,
        ignoreInitial: true,
    });
    watcher.on('add', (path) => {
        if (path.startsWith(Path.join('static', '/'))) copy(path);
    });
    watcher.on('change', (path) => {
        console.log(Chalk.blueBright(`[electron] `) + `Change in ${path}. reloading...`);

        if (path.startsWith(Path.join('static', '/'))) {
            copy(path);
        }

        restartElectron();
    });
}

start();
