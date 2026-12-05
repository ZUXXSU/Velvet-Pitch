import next from '@velvet/config/eslint/next';

export default [...next, { ignores: ['out/**'] }, { rules: { 'no-restricted-syntax': 'off' } }];
