export function version(value: string): {
  value: string;
  numbers: number[];
  prerelease: string[];
};
export function compare(left: string, right: string): number;
