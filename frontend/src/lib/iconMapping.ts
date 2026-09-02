/**
 * Icon Mapping Utilities for GOVINNOVATE Dashboard
 * Provides contextual icons for challenges and activities based on their data
 */

// Challenge-related keywords and their corresponding icons
const CHALLENGE_KEYWORDS = {
  // Traffic/Transportation
  traffic: ["traffic", "congestion", "mobility", "transport", "vehicle", "road", "commute"],
  transportIcon: "🚦", // Traffic light
  
  // Waste Management
  waste: ["waste", "garbage", "trash", "recycling", "landfill", "disposal", "sanitation"],
  wasteIcon: "♻️",
  
  // Water
  water: ["water", "aquatic", "river", "lake", "irrigation", "drainage", "sewage", "pipe"],
  waterIcon: "💧",
  
  // Energy/Power
  energy: ["energy", "power", "electricity", "solar", "renewable", "grid", "lightbulb"],
  energyIcon: "⚡",
  
  // Healthcare/Medical
  health: ["health", "medical", "hospital", "disease", "patient", "doctor", "clinic", "healthcare"],
  healthIcon: "🏥",
  
  // Education/Learning
  education: ["education", "school", "learning", "student", "university", "college", "training"],
  educationIcon: "🎓",
  
  // Environment/Sustainability
  environment: ["environment", "sustainability", "green", "ecology", "carbon", "emission", "forest"],
  environmentIcon: "🌍",
  
  // Public Safety/Security
  safety: ["safety", "security", "police", "crime", "protection", "emergency", "disaster"],
  safetyIcon: "🛡️",
  
  // Digital/E-Governance
  digital: ["digital", "e-governance", "government", "tech", "software", "platform", "data", "service"],
  digitalIcon: "💻",
  
  // Streetlights
  streetlight: ["streetlight", "light", "street", "lighting", "lamp", "illumination"],
  streetlightIcon: "🔦",
  
  // Agriculture
  agriculture: ["agriculture", "farming", "crop", "soil", "harvest", "livestock", "irrigation"],
  agricultureIcon: "🌾",
  
  // Urban Planning
  urbanPlanning: ["urban", "city", "planning", "infrastructure", "construction", "development"],
  urbanPlanningIcon: "🏗️",
};

/**
 * Get contextual icon for a challenge based on its title, description, or department
 */
export function getChallengeIcon(challenge: {
  title?: string;
  problem_description?: string;
  department?: string;
  problem_domains?: string;
}): string {
  const text = [
    challenge.title || "",
    challenge.problem_description || "",
    challenge.department || "",
    challenge.problem_domains || "",
  ]
    .join(" ")
    .toLowerCase();

  // Check each category
  if (CHALLENGE_KEYWORDS.traffic.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.transportIcon;
  if (CHALLENGE_KEYWORDS.waste.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.wasteIcon;
  if (CHALLENGE_KEYWORDS.water.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.waterIcon;
  if (CHALLENGE_KEYWORDS.energy.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.energyIcon;
  if (CHALLENGE_KEYWORDS.health.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.healthIcon;
  if (CHALLENGE_KEYWORDS.education.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.educationIcon;
  if (CHALLENGE_KEYWORDS.environment.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.environmentIcon;
  if (CHALLENGE_KEYWORDS.safety.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.safetyIcon;
  if (CHALLENGE_KEYWORDS.streetlight.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.streetlightIcon;
  if (CHALLENGE_KEYWORDS.agriculture.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.agricultureIcon;
  if (CHALLENGE_KEYWORDS.urbanPlanning.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.urbanPlanningIcon;
  if (CHALLENGE_KEYWORDS.digital.some(k => text.includes(k))) return CHALLENGE_KEYWORDS.digitalIcon;

  // Fallback icon for unknown challenges
  return "🎯";
}

// Activity event types and their icons
type ActivityType = 
  | "CHALLENGE_PUBLISHED"
  | "CHALLENGE_CREATED"
  | "PILOT_CREATED"
  | "STARTUP_SELECTED"
  | "PILOT_STARTED"
  | "PILOT_CHECKPOINT_COMPLETED"
  | "CHECKPOINT_COMPLETED"
  | "MILESTONE_COMPLETED"
  | "PILOT_DATA_UPLOADED"
  | "KPI_TARGET_ACHIEVED"
  | "KPI_IMPROVEMENT_DETECTED"
  | "PILOT_COMPLETED"
  | "PILOT_EVALUATION_COMPLETED"
  | "PILOT_SCALED"
  | "PILOT_STOPPED"
  | "PILOT_RETESTED"
  | "EVALUATION_SUBMITTED"
  | "ISSUE_DETECTED";

interface ActivityIconConfig {
  icon: string;
  color: string;
  bgColor: string;
}

const ACTIVITY_ICONS: Record<ActivityType, ActivityIconConfig> = {
  CHALLENGE_PUBLISHED: {
    icon: "🚀",
    color: "#10B981",
    bgColor: "#ECFDF5",
  },
  CHALLENGE_CREATED: {
    icon: "📋",
    color: "#5B4DFF",
    bgColor: "#EEF0FF",
  },
  PILOT_CREATED: {
    icon: "📋",
    color: "#5B4DFF",
    bgColor: "#EEF0FF",
  },
  STARTUP_SELECTED: {
    icon: "✓",
    color: "#10B981",
    bgColor: "#ECFDF5",
  },
  PILOT_STARTED: {
    icon: "▶",
    color: "#F59E0B",
    bgColor: "#FFFBEB",
  },
  PILOT_CHECKPOINT_COMPLETED: {
    icon: "🎯",
    color: "#10B981",
    bgColor: "#ECFDF5",
  },
  CHECKPOINT_COMPLETED: {
    icon: "🎯",
    color: "#10B981",
    bgColor: "#ECFDF5",
  },
  MILESTONE_COMPLETED: {
    icon: "✓",
    color: "#10B981",
    bgColor: "#ECFDF5",
  },
  PILOT_DATA_UPLOADED: {
    icon: "☁",
    color: "#5B4DFF",
    bgColor: "#EEF0FF",
  },
  KPI_TARGET_ACHIEVED: {
    icon: "🏆",
    color: "#10B981",
    bgColor: "#ECFDF5",
  },
  KPI_IMPROVEMENT_DETECTED: {
    icon: "📈",
    color: "#10B981",
    bgColor: "#ECFDF5",
  },
  PILOT_COMPLETED: {
    icon: "✓",
    color: "#10B981",
    bgColor: "#ECFDF5",
  },
  PILOT_EVALUATION_COMPLETED: {
    icon: "✔",
    color: "#5B4DFF",
    bgColor: "#EEF0FF",
  },
  PILOT_SCALED: {
    icon: "📈",
    color: "#10B981",
    bgColor: "#ECFDF5",
  },
  PILOT_STOPPED: {
    icon: "⏹",
    color: "#EF4444",
    bgColor: "#FEE2E2",
  },
  PILOT_RETESTED: {
    icon: "↻",
    color: "#F59E0B",
    bgColor: "#FFFBEB",
  },
  EVALUATION_SUBMITTED: {
    icon: "✔",
    color: "#5B4DFF",
    bgColor: "#EEF0FF",
  },
  ISSUE_DETECTED: {
    icon: "⚠",
    color: "#F59E0B",
    bgColor: "#FFFBEB",
  },
};

/**
 * Get icon and color for an activity event
 */
export function getActivityIcon(activity: ActivityType | { event_type?: string }): ActivityIconConfig {
  const activityType = typeof activity === "string" ? activity : activity.event_type;
  return ACTIVITY_ICONS[activityType as ActivityType] || {
    icon: "📌",
    color: "#6B7280",
    bgColor: "#F3F4F6",
  };
}

/**
 * Format relative time from ISO timestamp
 */
export function formatRelativeTime(isoTimestamp: string | Date): string {
  const date = typeof isoTimestamp === "string" ? new Date(isoTimestamp) : isoTimestamp;
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 2592000) return `${Math.floor(seconds / 86400)}d ago`;
  if (seconds < 31536000) return `${Math.floor(seconds / 2592000)}mo ago`;
  return `${Math.floor(seconds / 31536000)}y ago`;
}

/**
 * Determine activity type based on challenge status or pilot state
 */
export function determineActivityType(event: {
  status?: string;
  type?: string;
  created_at?: string;
  updated_at?: string;
}): ActivityType {
  if (event.status === "PUBLISHED") return "CHALLENGE_PUBLISHED";
  if (event.status === "DRAFT") return "CHALLENGE_CREATED";
  if (event.type === "PILOT_START") return "PILOT_STARTED";
  if (event.type === "PILOT_STOP") return "PILOT_STOPPED";
  if (event.type === "EVALUATION_COMPLETE") return "PILOT_EVALUATION_COMPLETED";
  
  return "CHALLENGE_CREATED"; // Default
}
