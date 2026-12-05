import { parseArgs } from 'node:util';
import pc from 'picocolors';
import { deployCommand } from './commands/deploy.js';
import { destroyCommand } from './commands/destroy.js';
import { doctorCommand } from './commands/doctor.js';
import { secretsSetCommand } from './commands/secrets.js';
import { setupCommand } from './commands/setup.js';
import { CommandError } from './lib/exec.js';
import { setAssumeYes } from './lib/ui.js';

const HELP = `${pc.bold('velvet')} - Velvet Pitch operator CLI

${pc.bold('Usage')}
  pnpm velvet setup   [--cloud aws|azure|gcp] [--yes] [--force] [--rebootstrap]
  pnpm velvet deploy  <staging|prod> [--yes] [--allow-dirty] [--skip-build] [--tag <tag>]
  pnpm velvet secrets set [--env <env>] [--key <KEY>] [--file <path>] [--restart|--no-restart]
  pnpm velvet doctor  [--env <env>] [--dns]
  pnpm velvet destroy <staging|prod>

${pc.bold('Global')}
  --yes        accept defaults / plans without prompting (typed confirmations still required)
  --verbose    echo every command (or VELVET_VERBOSE=1)
  VELVET_TF_BIN override the IaC binary (default: tofu, then terraform)

Contract: infra/contract/outputs.md · Operator guide: docs/SETUP.md · Runbook: docs/RUNBOOK.md`;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    args: process.argv.slice(2),
    allowPositionals: true,
    strict: true,
    options: {
      cloud: { type: 'string' },
      env: { type: 'string' },
      key: { type: 'string' },
      file: { type: 'string' },
      tag: { type: 'string' },
      yes: { type: 'boolean', short: 'y', default: false },
      force: { type: 'boolean', default: false },
      rebootstrap: { type: 'boolean', default: false },
      dns: { type: 'boolean', default: false },
      restart: { type: 'boolean' },
      'no-restart': { type: 'boolean' },
      'allow-dirty': { type: 'boolean', default: false },
      'skip-build': { type: 'boolean', default: false },
      verbose: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });

  if (values.verbose) process.env.VELVET_VERBOSE = '1';
  setAssumeYes(Boolean(values.yes));
  const [command, sub, arg] = positionals;

  if (values.help || !command || command === 'help') {
    console.log(HELP);
    return;
  }

  switch (command) {
    case 'setup':
      await setupCommand({ cloud: values.cloud, force: values.force, rebootstrap: values.rebootstrap });
      return;
    case 'deploy':
      await deployCommand({
        env: sub ?? values.env,
        allowDirty: values['allow-dirty'],
        skipBuild: values['skip-build'],
        tag: values.tag,
      });
      return;
    case 'secrets': {
      if (sub !== 'set') {
        console.error(`Unknown secrets subcommand "${sub ?? ''}". Did you mean \`velvet secrets set\`?`);
        process.exit(2);
      }
      const restart = values['no-restart'] ? false : values.restart;
      await secretsSetCommand({ env: values.env ?? arg, key: values.key, file: values.file, restart });
      return;
    }
    case 'doctor':
      await doctorCommand({ env: values.env ?? sub, dns: values.dns });
      return;
    case 'destroy':
      await destroyCommand({ env: sub ?? values.env });
      return;
    default:
      console.error(`Unknown command "${command}".\n`);
      console.log(HELP);
      process.exit(2);
  }
}

main().catch((err: unknown) => {
  if (err instanceof CommandError) {
    console.error(pc.red(err.message));
  } else if (err instanceof Error) {
    console.error(pc.red(process.env.VELVET_VERBOSE === '1' ? (err.stack ?? err.message) : err.message));
  } else {
    console.error(pc.red(String(err)));
  }
  process.exit(1);
});
