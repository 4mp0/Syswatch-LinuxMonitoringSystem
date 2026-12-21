export interface SensorInfo {
  name: string;
  label: string;
  temperatureCelsius: number;
  highThresholdCelsius: number | null;
  criticalThresholdCelsius: number | null;
}
