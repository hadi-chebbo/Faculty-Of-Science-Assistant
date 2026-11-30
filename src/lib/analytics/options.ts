import type { CaptureResult, PostHogConfig } from "posthog-js";

// The SDK configuration (EU cloud, through our own domain). Visitors are counted without cookies
// or stored ids (`cookieless_mode: "always"`: nothing is written to cookies, localStorage or
// sessionStorage). Only page views and the catalogued events are sent: no autocapture, no
// session recording, and every other PostHog product that stores, fetches or sends more is off.
// Read from the installed SDK's `PostHogConfig`; re-check the names when upgrading it.
export function buildPostHogOptions(beforeSend: (event: CaptureResult | null) => CaptureResult | null): Partial<PostHogConfig> {
  return {
    api_host: "/ingest",
    ui_host: "https://eu.posthog.com",
    before_send: beforeSend,

    // Identity and storage.
    cookieless_mode: "always",
    persistence: "memory",
    person_profiles: "identified_only",

    // What is recorded: page views, one per path change (client-side navigations included).
    capture_pageview: "history_change",
    capture_pageleave: false,
    autocapture: false,
    rageclick: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    capture_exceptions: false,
    capture_performance: false,
    capture_webmcp: false,
    disable_scroll_properties: true,
    // Text and attributes are masked as a second guard if anything ever captures elements.
    mask_all_text: true,
    mask_all_element_attributes: true,

    // Products that are off, and the requests they would make.
    disable_session_recording: true,
    disable_surveys: true,
    disable_surveys_automatic_display: true,
    disable_product_tours: true,
    disable_conversations: true,
    disable_web_experiments: true,
    // No /flags and no remote-config request: nothing is fetched, only events are sent.
    advanced_disable_flags: true,
    advanced_disable_feature_flags: true,
    advanced_disable_feature_flags_on_first_load: true,
    advanced_disable_toolbar_metrics: true,
    remote_config_refresh_interval_ms: 0,
    // The SDK never loads extra scripts, so the toolbar and the recorder cannot appear.
    disable_external_dependency_loading: true,
    // No test-user marker derived from the host name.
    internal_or_test_user_hostname: null,
  };
}
