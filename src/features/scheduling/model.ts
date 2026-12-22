export type Address = {
  id: string;
  label: string;
  apartment_id?: string | null;
  line1: string;
  line2: string | null;
  landmark: string | null;
  pincode: string;
  city: string;
  state: string;
};

export type Hold = {
  id: string;
  draftId: string;
  tutorId: string;
  start: string;
  end: string;
  expiresAt: string;
  addressSnapshot: Omit<Address, "id">;
  tutor: {
    name: string;
    qualification: string | null;
    institution: string | null;
    bio: string | null;
    teachingApproach: string | null;
    languages: string[];
    assignments: { board: string; grade: string; subject: string }[];
    challengeFit: boolean;
    continuity: boolean;
  };
};

export type SchedulingState = {
  addresses: Address[];
  addressId: string | null;
  revision: number;
  covered: boolean;
  slots: { start: string; available: boolean }[];
  today: string;
  serverNow: string;
  hold: Hold | null;
  notice: "expired" | "availability_changed" | "slot_unavailable" | null;
  responseBy: string | null;
  handoff: Hold | null;
};

export type AssistanceReason = "no_slots" | "alternative_tutor" | "unsupported_area";
export type SchedulingOperation = "state" | "save_address" | "select_address" | "reserve" | "release" | "assist" | "handoff" | "view";
