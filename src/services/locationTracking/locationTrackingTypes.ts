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

export interface LocationTrackingDebugState {
  account: string | null;
  updated_at: string | null;
  task_registered: boolean;
  task_running: boolean;
  foreground_permission: string | null;
  background_permission: string | null;
  consent: LocationTrackingConsent | null;
  consent_source: 'live' | 'cache' | 'none';
  last_consent_checked_at: string | null;
  last_reconcile_at: string | null;
  last_reconcile_result: string | null;
  last_start_at: string | null;
  last_start_result: string | null;
  last_stop_at: string | null;
  last_stop_reason: string | null;
  last_capture_at: string | null;
  last_capture_latitude: number | null;
  last_capture_longitude: number | null;
  last_capture_accuracy_meters: number | null;
  last_enqueue_at: string | null;
  last_background_task_invocation_at: string | null;
  last_flush_at: string | null;
  last_flush_result: string | null;
  last_sent_at: string | null;
  last_sent_count: number;
  last_background_post_attempt_at: string | null;
  last_background_post_result: string | null;
  last_background_post_status: number | null;
  last_background_post_error: string | null;
  last_background_next_update_at: string | null;
  last_foreground_post_attempt_at: string | null;
  last_foreground_post_result: string | null;
  last_foreground_post_status: number | null;
  last_foreground_post_error: string | null;
  last_foreground_next_update_at: string | null;
  queue_size: number;
  last_error: string | null;
}
