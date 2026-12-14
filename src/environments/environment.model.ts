export interface AppEnvironment {
  envName: 'dev' | 'prod';
  firestoreEnv: 'dev' | 'prod';
  isDevEnv: boolean;
  label: string;
  hostingUrl: string;
}
