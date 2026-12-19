export interface LocationTrackingConsent {
  feature_enabled: boolean;
  is_marketing_employee: boolean;
  consented: boolean;
  out_of_office: boolean;
  active_attendance: boolean;
  interval_minutes: number;
}

export interface QueuedLocationPoint {
  id: string;
  account: string;
  latitude: number;
  longitude: number;
  accuracy_meters: number;
  captured_at: string;
  retry_count: number;
  next_retry_at: string;
}
