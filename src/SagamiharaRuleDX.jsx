import { useState, useEffect, useCallback, useRef } from "react";

const SAGAMIHARA_RULE_TIMEOUT_SECONDS = 1200;
// const DEMO_TIMEOUT_SECONDS = 120;
const MAX_EXTENSIONS = 2;
const EXTENSION_SECONDS = 300;

function createInitialHospitals() {
  return [
    {
      id: "kitasato",
      name: "北里大学病院",
      level: "三次救急",
      isHub: true,
      status: "available",
      lastUpdate: new Date().toISOString(),
      tags: [
        "外科OK",
        "脳外OK",
        "心臓OK",
        "小児OK",
        "精神合併症OK",
        "CT可",
        "MRI可",
        "手術室可",
      ],
      duty: [
        { dept: "救急科", type: "院内", doctor: "救急専門医", available: true },
        { dept: "脳神経外科", type: "院内", doctor: "脳外専門医", available: true },
        { dept: "循環器内科", type: "オンコール", doctor: "循環器専門医", available: true },
        { dept: "整形外科", type: "オンコール", doctor: "整形専門医", available: true },
        { dept: "小児科", type: "院内", doctor: "小児専門医", available: true },
        { dept: "精神科", type: "院内", doctor: "精神科専門医", available: true },
      ],
      equipment: { ct: "稼働中", mri: "稼働中", op: "1室使用可", icu: "残2床" },
      beds: { total: 8, available: 3 },
      notes: "相模原ルール一時受入対応病院",
    },
    {
      id: "sagamihara-kyodo",
      name: "相模原協同病院",
      level: "二次救急",
      isHub: false,
      status: "conditional",
      lastUpdate: new Date(Date.now() - 600000).toISOString(),
      tags: ["外科OK", "小児NG", "精神合併症NG", "CT可", "MRI待ち長い", "手術室可"],
      duty: [
        { dept: "外科", type: "院内", doctor: "消化器外科専門医", available: true },
        { dept: "内科", type: "院内", doctor: "総合内科専門医", available: true },
        { dept: "整形外科", type: "オンコール", doctor: "整形専門医", available: true },
      ],
      equipment: { ct: "稼働中", mri: "待ち30分", op: "1室使用可", icu: "残1床" },
      beds: { total: 6, available: 2 },
      notes: "本日二次当番病院",
    },
    {
      id: "toho-sagamihara",
      name: "東芝林間病院",
      level: "二次救急",
      isHub: false,
      status: "available",
      lastUpdate: new Date(Date.now() - 1200000).toISOString(),
      tags: ["外科OK", "小児NG", "精神合併症NG", "CT可", "当直2人"],
      duty: [
        { dept: "外科", type: "院内", doctor: "一般外科専門医", available: true },
        { dept: "内科", type: "院内", doctor: "総合内科専門医", available: true },
      ],
      equipment: { ct: "稼働中", mri: "停止中", op: "使用不可", icu: "なし" },
      beds: { total: 4, available: 2 },
      notes: "",
    },
    {
      id: "sagami-national",
      name: "相模原病院",
      level: "二次救急",
      isHub: false,
      status: "unavailable",
      lastUpdate: new Date(Date.now() - 300000).toISOString(),
      tags: ["外科NG", "内科のみ", "CT可", "当直1人"],
      duty: [{ dept: "内科", type: "院内", doctor: "呼吸器内科専門医", available: true }],
      equipment: { ct: "稼働中", mri: "稼働中", op: "使用不可", icu: "残1床" },
      beds: { total: 4, available: 0 },
      notes: "満床のため受入停止中",
    },
    {
      id: "sagamiono",
      name: "相模野病院",
      level: "二次救急",
      isHub: false,
      status: "conditional",
      lastUpdate: new Date(Date.now() - 900000).toISOString(),
      tags: ["外科OK", "小児NG", "精神合併症OK", "CT可", "MRI可"],
      duty: [
        { dept: "外科", type: "院内", doctor: "消化器外科専門医", available: true },
        { dept: "内科", type: "院内", doctor: "総合内科専門医", available: true },
        { dept: "精神科", type: "オンコール", doctor: "精神科専門医", available: true },
      ],
      equipment: { ct: "稼働中", mri: "稼働中", op: "1室使用可", icu: "なし" },
      beds: { total: 5, available: 1 },
      notes: "精神身体合併症対応可",
    },
  ];
}

const CHIEF_COMPLAINTS = [
  {
    id: "chest_pain",
    label: "胸痛",
    category: "循環器",
    requires: ["循環器内科", "心臓血管外科"],
    equipment: ["ct"],
  },
  {
    id: "stroke",
    label: "脳卒中疑い（片麻痺・構音障害）",
    category: "脳神経",
    requires: ["脳神経外科", "脳神経内科"],
    equipment: ["ct", "mri"],
  },
  {
    id: "abdominal",
    label: "急性腹症",
    category: "消化器",
    requires: ["外科", "消化器外科"],
    equipment: ["ct"],
  },
  {
    id: "trauma_severe",
    label: "重症外傷（多発外傷）",
    category: "外傷",
    requires: ["救急科", "外科"],
    equipment: ["ct", "op"],
    level: "三次",
  },
  {
    id: "trauma_mild",
    label: "軽症～中等症外傷",
    category: "外傷",
    requires: ["外科", "整形外科"],
    equipment: ["ct"],
  },
  { id: "pediatric", label: "小児救急", category: "小児", requires: ["小児科"], equipment: [] },
  {
    id: "psychiatric",
    label: "精神身体合併症",
    category: "精神",
    requires: ["精神科"],
    equipment: [],
  },
  {
    id: "respiratory",
    label: "呼吸困難",
    category: "呼吸器",
    requires: ["内科", "呼吸器内科"],
    equipment: ["ct"],
  },
  {
    id: "cardiac_arrest",
    label: "心肺停止（CPA）",
    category: "救急",
    requires: ["救急科"],
    equipment: ["ct"],
    level: "三次",
  },
  {
    id: "burns",
    label: "広範囲熱傷",
    category: "外傷",
    requires: ["救急科", "外科"],
    equipment: ["op"],
    level: "三次",
  },
  { id: "orthopedic", label: "骨折・脱臼", category: "整形", requires: ["整形外科"], equipment: [] },
  { id: "general", label: "内科系一般", category: "内科", requires: ["内科"], equipment: [] },
];

const SEVERITY_LEVELS = [
  { id: "critical", label: "重症（生命の危機）", color: "#dc2626" },
  { id: "severe", label: "中等症（入院見込み）", color: "#f59e0b" },
  { id: "mild", label: "軽症（帰宅見込み）", color: "#22c55e" },
];

const AGE_GROUPS = [
  { id: "infant", label: "乳児（0-1歳）", isPediatric: true },
  { id: "child", label: "小児（1-15歳）", isPediatric: true },
  { id: "adult", label: "成人（16-64歳）", isPediatric: false },
  { id: "elderly", label: "高齢者（65歳以上）", isPediatric: false },
];

const JCS_SCALE = [
  {
    group: "I桁（覚醒している）",
    color: "rgba(16,185,129,0.1)",
    borderColor: "rgba(16,185,129,0.3)",
    items: [
      { value: 0, code: "0", label: "清明（意識清明）" },
      { value: 1, code: "I-1", label: "見当識は保たれているがどこかおかしい" },
      { value: 2, code: "I-2", label: "見当識障害あり" },
      { value: 3, code: "I-3", label: "自分の名前・生年月日が言えない" },
    ],
  },
  {
    group: "II桁（刺激で覚醒）",
    color: "rgba(245,158,11,0.1)",
    borderColor: "rgba(245,158,11,0.3)",
    items: [
      { value: 10, code: "II-10", label: "呼びかけで開眼する" },
      { value: 20, code: "II-20", label: "大声・体揺すりで開眼する" },
      { value: 30, code: "II-30", label: "痛み刺激＋呼びかけでかろうじて開眼する" },
    ],
  },
  {
    group: "III桁（刺激でも覚醒しない）",
    color: "rgba(239,68,68,0.1)",
    borderColor: "rgba(239,68,68,0.3)",
    items: [
      { value: 100, code: "III-100", label: "痛みに対し払いのけるなどの動作をする" },
      { value: 200, code: "III-200", label: "痛み刺激で手足を動かしたり顔をしかめたりする" },
      { value: 300, code: "III-300", label: "痛み刺激に全く反応しない" },
    ],
  },
];

const GCS_SCALE = {
  E: {
    label: "E（開眼）",
    items: [
      { value: 4, code: "E4", label: "自発的に開眼" },
      { value: 3, code: "E3", label: "音声により開眼" },
      { value: 2, code: "E2", label: "疼痛により開眼" },
      { value: 1, code: "E1", label: "開眼しない" },
    ],
  },
  V: {
    label: "V（言語反応）",
    items: [
      { value: 5, code: "V5", label: "見当識あり" },
      { value: 4, code: "V4", label: "混乱した会話" },
      { value: 3, code: "V3", label: "不適切な言葉" },
      { value: 2, code: "V2", label: "理解できない音声" },
      { value: 1, code: "V1", label: "発語なし" },
    ],
  },
  M: {
    label: "M（運動反応）",
    items: [
      { value: 6, code: "M6", label: "命令に従う" },
      { value: 5, code: "M5", label: "疼痛部へ手を持っていく" },
      { value: 4, code: "M4", label: "逃避反応（引っ込める）" },
      { value: 3, code: "M3", label: "異常屈曲反応" },
      { value: 2, code: "M2", label: "伸展反応" },
      { value: 1, code: "M1", label: "全く動かない" },
    ],
  },
};

const EQUIPMENT_LABELS = {
  ct: "CT",
  mri: "MRI",
  op: "手術室",
};

function getComplaintById(id) {
  return CHIEF_COMPLAINTS.find((item) => item.id === id) || null;
}

function getSeverityById(id) {
  return SEVERITY_LEVELS.find((item) => item.id === id) || null;
}

function getAgeGroupById(id) {
  return AGE_GROUPS.find((item) => item.id === id) || null;
}

function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const m = String(Math.floor(safe / 60)).padStart(2, "0");
  const s = String(safe % 60).padStart(2, "0");
  return `${m}:${s}`;
}

function getConsciousnessText(consciousness) {
  if (!consciousness) return "意識評価なし";
  if (consciousness.scale === "JCS") {
    return `JCS ${consciousness.code || consciousness.value}`;
  }
  if (consciousness.scale === "GCS") {
    return `GCS ${consciousness.total}`;
  }
  return "意識評価なし";
}

function buildPatientSummary(patient) {
  const complaint = getComplaintById(patient.complaint)?.label || "主訴未設定";
  const severity = getSeverityById(patient.severity)?.label || "重症度未設定";
  const age = getAgeGroupById(patient.ageGroup)?.label || "年齢未設定";
  const consciousness = getConsciousnessText(patient.consciousness);
  return `${complaint} / ${severity} / ${age} / ${consciousness}`;
}

function departmentMatch(required, dept) {
  if (!required || !dept) return false;
  const req = required.replace(/\s/g, "");
  const dep = dept.replace(/\s/g, "");
  if (req.includes(dep) || dep.includes(req)) return true;
  const aliasMap = {
    心臓血管外科: ["循環器内科", "循環器"],
    脳神経内科: ["脳神経外科", "脳外"],
    救急科: ["救急"],
    消化器外科: ["外科"],
    呼吸器内科: ["内科"],
  };
  const aliases = aliasMap[req] || [];
  return aliases.some((alias) => dep.includes(alias));
}

function hasRelatedDepartment(complaint, duty) {
  if (!complaint) return false;
  if (complaint.category === "消化器") {
    return duty.some((item) => item.available && item.dept.includes("外科"));
  }
  if (complaint.category === "内科" || complaint.category === "呼吸器" || complaint.category === "循環器") {
    return duty.some((item) => item.available && item.dept.includes("内科"));
  }
  return false;
}

function isEquipmentBlocked(equipmentValue) {
  return /停止|不可|なし/.test(equipmentValue || "");
}

function runTriageExclusion(hospitals, patientData) {
  const complaint = getComplaintById(patientData.complaint);
  const ageGroup = getAgeGroupById(patientData.ageGroup);

  return hospitals.map((hospital) => {
    let score = 85;
    let excluded = false;
    const reasons = [];
    const cautions = [];

    // Step 1: 受入停止チェック
    if (hospital.status === "unavailable") {
      excluded = true;
      score = 0;
      reasons.push("受入停止中");
    }

    // Step 2: 救急レベルチェック
    if (!excluded && complaint?.level === "三次" && hospital.level !== "三次救急") {
      excluded = true;
      score = 0;
      reasons.push("三次救急対応が必要");
    }

    // Step 3: 必要診療科チェック
    if (!excluded && complaint) {
      const hasRequired = complaint.requires.some((requiredDept) =>
        hospital.duty.some((dutyItem) => dutyItem.available && departmentMatch(requiredDept, dutyItem.dept)),
      );
      if (!hasRequired) {
        if (hasRelatedDepartment(complaint, hospital.duty)) {
          score -= 20;
          cautions.push("必要診療科が限定的");
        } else {
          score -= 60;
          excluded = true;
          reasons.push("必要診療科の当直が不在");
        }
      }
    }

    // Step 4: 設備チェック
    if (!excluded && complaint) {
      for (let i = 0; i < complaint.equipment.length; i += 1) {
        const key = complaint.equipment[i];
        const value = hospital.equipment[key];
        if ((key === "ct" || key === "op") && isEquipmentBlocked(value)) {
          excluded = true;
          score = 0;
          reasons.push(`${EQUIPMENT_LABELS[key]}が利用不可`);
          break;
        }
        if (key === "mri" && isEquipmentBlocked(value)) {
          score -= 30;
          cautions.push("MRIが利用困難");
        }
        if (/待ち/.test(value || "")) {
          score -= 15;
          cautions.push(`${EQUIPMENT_LABELS[key]}が混雑中`);
        }
      }
    }

    // Step 5: 小児チェック
    if (!excluded && ageGroup?.isPediatric) {
      const hasPediatricNgTag = hospital.tags.some((tag) => tag.includes("小児NG"));
      const hasPediatricDuty = hospital.duty.some((item) => item.available && departmentMatch("小児科", item.dept));
      if (hasPediatricNgTag) {
        excluded = true;
        score = 0;
        reasons.push("小児受入不可");
      } else if (!hasPediatricDuty) {
        score -= 40;
        cautions.push("小児科当直が不在");
      }
    }

    // Step 6: 精神科チェック
    if (!excluded && patientData.complaint === "psychiatric") {
      const hasPsych = hospital.duty.some((item) => item.available && departmentMatch("精神科", item.dept));
      if (!hasPsych) {
        excluded = true;
        score = 0;
        reasons.push("精神科当直が不在");
      }
    }

    // Step 7: 空床チェック
    if (!excluded && hospital.beds.available === 0 && patientData.severity !== "mild") {
      excluded = true;
      score = 0;
      reasons.push("空床なし");
    }

    // Step 8: ハブボーナス
    if (!excluded && hospital.isHub && patientData.severity === "critical") {
      score += 20;
    }

    // Step 9: 意識レベル反映
    if (!excluded && patientData.consciousness) {
      if (patientData.consciousness.scale === "JCS") {
        const value = patientData.consciousness.value;
        if (value >= 100) {
          if (hospital.level !== "三次救急") score -= 30;
          if (hospital.isHub) score += 15;
        } else if (value >= 10 && value <= 30) {
          if (hospital.level !== "三次救急") score -= 10;
        }
      }
      if (patientData.consciousness.scale === "GCS") {
        const total = patientData.consciousness.total;
        if (total <= 8) {
          if (hospital.level !== "三次救急") score -= 30;
          if (hospital.isHub) score += 15;
        } else if (total >= 9 && total <= 12) {
          if (hospital.level !== "三次救急") score -= 10;
        }
      }
    }

    if (!excluded && hospital.status === "conditional") {
      score -= 10;
      cautions.push("条件付き受入");
    }

    const matchScore = Math.max(0, Math.min(100, score));
    return {
      ...hospital,
      excluded,
      reason: excluded ? reasons.join(" / ") : cautions.join(" / "),
      matchScore,
    };
  });
}

function StatusBadge({ status, size = "normal" }) {
  const map = {
    available: {
      label: "受入可",
      background: "#065f46",
      color: "#6ee7b7",
      dot: "#10b981",
    },
    conditional: {
      label: "条件付可",
      background: "#78350f",
      color: "#fcd34d",
      dot: "#f59e0b",
    },
    unavailable: {
      label: "受入不可",
      background: "#7f1d1d",
      color: "#fca5a5",
      dot: "#ef4444",
    },
  };
  const ui = map[status] || map.unavailable;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: size === "small" ? 4 : 6,
        padding: size === "small" ? "2px 6px" : "3px 8px",
        borderRadius: 6,
        background: ui.background,
        color: ui.color,
        fontSize: size === "small" ? 10 : 11,
        fontWeight: 700,
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: "50%", background: ui.dot }} />
      {ui.label}
    </span>
  );
}

function Tag({ label }) {
  let background = "rgba(99,102,241,0.16)";
  let color = "#c4b5fd";
  if (/NG|不可|なし|停止/.test(label)) {
    background = "rgba(239,68,68,0.16)";
    color = "#fca5a5";
  } else if (/待ち|1人/.test(label)) {
    background = "rgba(245,158,11,0.16)";
    color = "#fcd34d";
  } else if (/OK|可/.test(label)) {
    background = "rgba(16,185,129,0.16)";
    color = "#6ee7b7";
  }

  return (
    <span
      style={{
        padding: "2px 8px",
        borderRadius: 6,
        fontSize: 10,
        fontWeight: 700,
        background,
        color,
      }}
    >
      {label}
    </span>
  );
}

function TimeAgo({ date }) {
  const [, setTick] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setTick((v) => v + 1);
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const diffMs = Math.max(0, Date.now() - new Date(date).getTime());
  const minutes = Math.floor(diffMs / 60000);
  let text = "";
  let color = "#fca5a5";

  if (minutes < 5) {
    text = "たった今更新";
    color = "#6ee7b7";
  } else if (minutes < 15) {
    text = `${minutes}分前`;
    color = "#fcd34d";
  } else if (minutes < 60) {
    text = `${minutes}分前`;
    color = "#fca5a5";
  } else {
    const hours = Math.floor(minutes / 60);
    text = `${hours}時間前`;
    color = "#fca5a5";
  }

  return (
    <span style={{ fontSize: 11, fontWeight: 600, color }}>
      {text}
    </span>
  );
}

function AppHeader({ view, setView }) {
  return (
    <header
      style={{
        position: "sticky",
        top: 0,
        zIndex: 100,
        height: 64,
        background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
        borderBottom: "1px solid rgba(99,102,241,0.3)",
        padding: "0 16px",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 8,
            background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#fff",
            fontSize: 16,
            fontWeight: 800,
          }}
        >
          Mf
        </div>
        <div>
          <div style={{ fontSize: 15, fontWeight: 700, color: "#f8fafc", lineHeight: 1.2 }}>
            相模原ルール DX
          </div>
          <div
            style={{
              fontSize: 10,
              fontWeight: 500,
              color: "#94a3b8",
              textTransform: "uppercase",
              letterSpacing: 0.5,
            }}
          >
            Sagamihara Emergency OS — Mediforma
          </div>
        </div>
      </div>
      <div
        style={{
          background: "rgba(255,255,255,0.06)",
          borderRadius: 10,
          padding: 4,
          display: "flex",
          gap: 4,
        }}
      >
        <button
          type="button"
          onClick={() => setView("ems")}
          style={{
            border: "none",
            borderRadius: 8,
            padding: "8px 12px",
            background: view === "ems" ? "#ef4444" : "transparent",
            color: view === "ems" ? "#fff" : "#94a3b8",
            fontSize: 12,
            fontWeight: 700,
            cursor: "pointer",
            transition: "all 0.2s",
          }}
        >
          🚑 救急隊
        </button>
        <button
          type="button"
          onClick={() => setView("hospital")}
          style={{
            border: "none",
            borderRadius: 8,
            padding: "8px 12px",
            background: view === "hospital" ? "#6366f1" : "transparent",
            color: view === "hospital" ? "#fff" : "#94a3b8",
            fontSize: 12,
            fontWeight: 700,
            cursor: "pointer",
            transition: "all 0.2s",
          }}
        >
          🏥 病院管理
        </button>
      </div>
    </header>
  );
}

function EMSView({ hospitals }) {
  const [complaint, setComplaint] = useState("");
  const [severity, setSeverity] = useState("");
  const [ageGroup, setAgeGroup] = useState("");
  const [consciousness, setConsciousness] = useState(null);
  const [freeText, setFreeText] = useState("");

  const [showResults, setShowResults] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [selectedHospital, setSelectedHospital] = useState(null);
  const [activePatients, setActivePatients] = useState([]);
  const [currentPatientIndex, setCurrentPatientIndex] = useState(-1);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [consciousnessMode, setConsciousnessMode] = useState("JCS");
  const [selectedJcsValue, setSelectedJcsValue] = useState(null);
  const [gcsValues, setGcsValues] = useState({ E: null, V: null, M: null });

  const countdownIntervalRef = useRef(null);
  const responseTimeoutsRef = useRef([]);

  const currentPatient =
    currentPatientIndex >= 0 && currentPatientIndex < activePatients.length
      ? activePatients[currentPatientIndex]
      : null;

  const currentPatientData = currentPatient
    ? {
        complaint: currentPatient.complaint,
        severity: currentPatient.severity,
        ageGroup: currentPatient.ageGroup,
        consciousness: currentPatient.consciousness,
        freeText: currentPatient.freeText,
      }
    : { complaint, severity, ageGroup, consciousness, freeText };

  const triageResults =
    showResults && currentPatient
      ? runTriageExclusion(hospitals, currentPatientData).sort((a, b) => b.matchScore - a.matchScore)
      : [];
  const candidateHospitals = triageResults.filter((item) => !item.excluded);
  const excludedHospitals = triageResults.filter((item) => item.excluded);

  const updatePatientById = useCallback((patientId, updater) => {
    setActivePatients((prev) =>
      prev.map((session) => {
        if (session.id !== patientId) return session;
        return updater(session);
      }),
    );
  }, []);

  useEffect(() => {
    countdownIntervalRef.current = setInterval(() => {
      setActivePatients((prev) =>
        prev.map((session) => {
          if (session.status !== "searching") return session;
          if (session.remaining <= 0) return session;
          return { ...session, remaining: session.remaining - 1 };
        }),
      );
    }, 1000);

    return () => {
      if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
      responseTimeoutsRef.current.forEach((timerId) => clearTimeout(timerId));
      responseTimeoutsRef.current = [];
    };
  }, []);

  const resetForm = useCallback(() => {
    setComplaint("");
    setSeverity("");
    setAgeGroup("");
    setConsciousness(null);
    setFreeText("");
    setConsciousnessMode("JCS");
    setSelectedJcsValue(null);
    setGcsValues({ E: null, V: null, M: null });
  }, []);

  const fillFormFromPatient = useCallback((patient) => {
    setComplaint(patient.complaint);
    setSeverity(patient.severity);
    setAgeGroup(patient.ageGroup);
    setConsciousness(patient.consciousness || null);
    setFreeText(patient.freeText || "");
    if (patient.consciousness?.scale === "JCS") {
      setConsciousnessMode("JCS");
      setSelectedJcsValue(patient.consciousness.value);
      setGcsValues({ E: null, V: null, M: null });
    } else if (patient.consciousness?.scale === "GCS") {
      setConsciousnessMode("GCS");
      setSelectedJcsValue(null);
      setGcsValues({
        E: patient.consciousness.E,
        V: patient.consciousness.V,
        M: patient.consciousness.M,
      });
    } else {
      setConsciousnessMode("JCS");
      setSelectedJcsValue(null);
      setGcsValues({ E: null, V: null, M: null });
    }
  }, []);

  useEffect(() => {
    if (consciousnessMode === "JCS") {
      if (selectedJcsValue === null) {
        setConsciousness(null);
        return;
      }
      const selected = JCS_SCALE.flatMap((group) => group.items).find((item) => item.value === selectedJcsValue);
      if (selected) {
        setConsciousness({
          scale: "JCS",
          value: selected.value,
          code: selected.code,
          label: selected.label,
        });
      } else {
        setConsciousness(null);
      }
      return;
    }
    if (gcsValues.E && gcsValues.V && gcsValues.M) {
      setConsciousness({
        scale: "GCS",
        E: gcsValues.E,
        V: gcsValues.V,
        M: gcsValues.M,
        total: gcsValues.E + gcsValues.V + gcsValues.M,
      });
    } else {
      setConsciousness(null);
    }
  }, [consciousnessMode, selectedJcsValue, gcsValues]);

  const startNewPatient = useCallback(() => {
    resetForm();
    setShowResults(false);
    setShowEditForm(false);
    setCurrentPatientIndex(-1);
    setSelectedHospital(null);
    setHistoryOpen(false);
  }, [resetForm]);

  const openPatientTab = useCallback(
    (index) => {
      const patient = activePatients[index];
      if (!patient) return;
      setCurrentPatientIndex(index);
      fillFormFromPatient(patient);
      setShowResults(true);
      setShowEditForm(false);
      setSelectedHospital(null);
      setHistoryOpen(false);
    },
    [activePatients, fillFormFromPatient],
  );

  const handleSearch = useCallback(() => {
    if (!complaint || !severity || !ageGroup) return;
    const now = Date.now();
    const complaintLabel = getComplaintById(complaint)?.label || "";

    if (showResults && showEditForm && currentPatient) {
      const patientId = currentPatient.id;
      updatePatientById(patientId, (session) => ({
        ...session,
        complaint,
        complaintLabel,
        severity,
        ageGroup,
        consciousness,
        freeText,
        status: "searching",
        decidedHospital: null,
        decidedAt: null,
        inquirySent: {},
        history: [
          ...session.history,
          {
            timestamp: now,
            complaint,
            severity,
            ageGroup,
            consciousness,
            freeText,
          },
        ],
      }));
      setShowEditForm(false);
      setSelectedHospital(null);
      return;
    }

    const newSession = {
      id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`,
      complaint,
      complaintLabel,
      severity,
      ageGroup,
      consciousness,
      freeText,
      startedAt: now,
      duration: SAGAMIHARA_RULE_TIMEOUT_SECONDS,
      remaining: SAGAMIHARA_RULE_TIMEOUT_SECONDS,
      extensionCount: 0,
      status: "searching",
      decidedHospital: null,
      decidedAt: null,
      history: [{ timestamp: now, complaint, severity, ageGroup, consciousness, freeText }],
      inquirySent: {},
    };

    const nextIndex = activePatients.length;
    setActivePatients((prev) => [...prev, newSession]);
    setCurrentPatientIndex(nextIndex);
    setShowResults(true);
    setShowEditForm(false);
    setSelectedHospital(null);
    setHistoryOpen(false);
  }, [
    complaint,
    severity,
    ageGroup,
    showResults,
    showEditForm,
    currentPatient,
    consciousness,
    freeText,
    activePatients.length,
    updatePatientById,
  ]);

  const handleOpenEdit = useCallback(() => {
    if (!currentPatient) return;
    fillFormFromPatient(currentPatient);
    setShowEditForm(true);
  }, [currentPatient, fillFormFromPatient]);

  const sendInquiryToHospital = useCallback(
    (hospitalId) => {
      if (!currentPatient) return;
      const patientId = currentPatient.id;
      updatePatientById(patientId, (session) => ({
        ...session,
        inquirySent: { ...session.inquirySent, [hospitalId]: true },
      }));
      const timerId = setTimeout(() => {
        updatePatientById(patientId, (session) => {
          if (session.inquirySent[hospitalId] !== true) return session;
          return {
            ...session,
            inquirySent: { ...session.inquirySent, [hospitalId]: "responded" },
          };
        });
      }, 2000);
      responseTimeoutsRef.current.push(timerId);
    },
    [currentPatient, updatePatientById],
  );

  const handleBulkInquiry = useCallback(() => {
    if (!currentPatient) return;
    candidateHospitals.forEach((hospital) => {
      const state = currentPatient.inquirySent[hospital.id];
      if (!state) sendInquiryToHospital(hospital.id);
    });
  }, [candidateHospitals, currentPatient, sendInquiryToHospital]);

  const decideHospital = useCallback(
    (hospitalName) => {
      if (!currentPatient) return;
      updatePatientById(currentPatient.id, (session) => ({
        ...session,
        status: "decided",
        decidedHospital: hospitalName,
        decidedAt: Date.now(),
      }));
    },
    [currentPatient, updatePatientById],
  );

  const startSagamiharaRule = useCallback(() => {
    if (!currentPatient) return;
    updatePatientById(currentPatient.id, (session) => ({
      ...session,
      status: "sagamihara_rule",
      decidedHospital: "北里大学病院",
      decidedAt: Date.now(),
    }));
  }, [currentPatient, updatePatientById]);

  const extendCountdown = useCallback(() => {
    if (!currentPatient || currentPatient.extensionCount >= MAX_EXTENSIONS) return;
    updatePatientById(currentPatient.id, (session) => ({
      ...session,
      duration: session.duration + EXTENSION_SECONDS,
      remaining: session.remaining + EXTENSION_SECONDS,
      extensionCount: session.extensionCount + 1,
    }));
  }, [currentPatient, updatePatientById]);

  const getCountdownTheme = useCallback((patient) => {
    if (!patient) {
      return {
        background: "rgba(16,185,129,0.08)",
        border: "rgba(16,185,129,0.3)",
        text: "#6ee7b7",
        progress: "#10b981",
      };
    }
    const ratio = patient.duration > 0 ? patient.remaining / patient.duration : 0;
    if (ratio >= 0.5) {
      return {
        background: "rgba(16,185,129,0.08)",
        border: "rgba(16,185,129,0.3)",
        text: "#6ee7b7",
        progress: "#10b981",
      };
    }
    if (ratio >= 0.25) {
      return {
        background: "rgba(245,158,11,0.08)",
        border: "rgba(245,158,11,0.3)",
        text: "#fcd34d",
        progress: "#f59e0b",
      };
    }
    if (ratio >= 0.1) {
      return {
        background: "rgba(249,115,22,0.08)",
        border: "rgba(249,115,22,0.3)",
        text: "#fdba74",
        progress: "#f97316",
      };
    }
    return {
      background: "rgba(239,68,68,0.1)",
      border: "rgba(239,68,68,0.4)",
      text: "#fca5a5",
      progress: "#ef4444",
    };
  }, []);

  const currentTheme = getCountdownTheme(currentPatient);
  const historyCount = currentPatient?.history?.length ? Math.max(0, currentPatient.history.length - 1) : 0;
  const canSearch = Boolean(complaint && severity && ageGroup);
  const gcsTotal =
    gcsValues.E && gcsValues.V && gcsValues.M ? gcsValues.E + gcsValues.V + gcsValues.M : null;
  const gcsColor =
    gcsTotal === null ? "#94a3b8" : gcsTotal >= 13 ? "#10b981" : gcsTotal >= 9 ? "#f59e0b" : "#ef4444";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {activePatients.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            overflowX: "auto",
            whiteSpace: "nowrap",
            paddingBottom: 2,
          }}
        >
          {activePatients.map((session, index) => {
            const active = index === currentPatientIndex && showResults && !showEditForm;
            return (
              <button
                key={session.id}
                type="button"
                onClick={() => openPatientTab(index)}
                style={{
                  borderRadius: 10,
                  border: `1px solid ${active ? "#6366f1" : "rgba(255,255,255,0.1)"}`,
                  background: active ? "rgba(99,102,241,0.15)" : "rgba(255,255,255,0.03)",
                  color: "#e2e8f0",
                  padding: "8px 10px",
                  minWidth: 220,
                  textAlign: "left",
                  cursor: "pointer",
                  transition: "all 0.2s",
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700 }}>
                  {session.id.slice(0, 6)} | {session.complaintLabel || "主訴なし"}
                </div>
                <div style={{ marginTop: 3, fontSize: 11, color: "#94a3b8" }}>
                  {session.status === "searching" && `残り ${formatTime(session.remaining)}`}
                  {session.status === "decided" && `✅ ${session.decidedHospital || "搬送先決定"}`}
                  {session.status === "sagamihara_rule" && (
                    <span style={{ color: "#c4b5fd", fontWeight: 700 }}>🔷 北里搬送</span>
                  )}
                </div>
              </button>
            );
          })}
          <button
            type="button"
            onClick={startNewPatient}
            style={{
              border: "none",
              borderRadius: 10,
              padding: "9px 12px",
              background: "#6366f1",
              color: "#fff",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            ＋ 新規患者
          </button>
        </div>
      )}

      {(!showResults || showEditForm) && (
        <section
          style={{
            background: "rgba(255,255,255,0.03)",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 16,
            padding: 24,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <h2 style={{ fontSize: 18, fontWeight: 700, color: "#f1f5f9" }}>📋 傷病者情報入力</h2>
            {showResults && (
              <button
                type="button"
                onClick={startNewPatient}
                style={{
                  border: "none",
                  borderRadius: 8,
                  padding: "8px 10px",
                  background: "rgba(99,102,241,0.2)",
                  color: "#c4b5fd",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                🆕 新規患者
              </button>
            )}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 14 }}>
            <div style={{ gridColumn: "1 / -1" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", marginBottom: 6 }}>主訴・症状 *</div>
              <select
                value={complaint}
                onChange={(event) => setComplaint(event.target.value)}
                style={{
                  width: "100%",
                  borderRadius: 8,
                  border: "1px solid rgba(255,255,255,0.12)",
                  background: "rgba(255,255,255,0.06)",
                  color: "#f1f5f9",
                  padding: "10px 12px",
                  outline: "none",
                  fontSize: 13,
                }}
              >
                <option value="">主訴を選択してください</option>
                {CHIEF_COMPLAINTS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ gridColumn: "1 / -1" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", marginBottom: 6 }}>重症度 *</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {SEVERITY_LEVELS.map((item) => {
                  const selected = severity === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSeverity(item.id)}
                      style={{
                        flex: 1,
                        minWidth: 120,
                        borderRadius: 8,
                        border: `1px solid ${selected ? item.color : "rgba(255,255,255,0.1)"}`,
                        background: selected ? `${item.color}20` : "rgba(255,255,255,0.02)",
                        color: selected ? item.color : "#94a3b8",
                        padding: "10px 12px",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                        transition: "all 0.2s",
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ gridColumn: "1 / -1" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", marginBottom: 6 }}>年齢区分 *</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {AGE_GROUPS.map((item) => {
                  const selected = ageGroup === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setAgeGroup(item.id)}
                      style={{
                        flex: 1,
                        minWidth: 80,
                        borderRadius: 8,
                        border: `1px solid ${selected ? "#6366f1" : "rgba(255,255,255,0.1)"}`,
                        background: selected ? "rgba(99,102,241,0.15)" : "rgba(255,255,255,0.02)",
                        color: selected ? "#c4b5fd" : "#94a3b8",
                        padding: "10px 8px",
                        fontSize: 12,
                        fontWeight: 700,
                        cursor: "pointer",
                        transition: "all 0.2s",
                      }}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ gridColumn: "1 / -1" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", marginBottom: 6 }}>意識レベル</div>
              <div
                style={{
                  display: "inline-flex",
                  gap: 4,
                  padding: 4,
                  background: "rgba(255,255,255,0.05)",
                  borderRadius: 10,
                  marginBottom: 10,
                }}
              >
                {["JCS", "GCS"].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setConsciousnessMode(mode)}
                    style={{
                      border: "none",
                      borderRadius: 8,
                      padding: "6px 10px",
                      background: consciousnessMode === mode ? "#6366f1" : "transparent",
                      color: consciousnessMode === mode ? "#fff" : "#94a3b8",
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              {consciousnessMode === "JCS" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {JCS_SCALE.map((group) => (
                    <div
                      key={group.group}
                      style={{
                        borderRadius: 8,
                        border: `1px solid ${group.borderColor}`,
                        background: group.color,
                        padding: 12,
                      }}
                    >
                      <div style={{ fontSize: 11, color: "#e2e8f0", fontWeight: 700, marginBottom: 8 }}>
                        {group.group}
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {group.items.map((item) => {
                          const selected = selectedJcsValue === item.value;
                          return (
                            <button
                              key={item.code}
                              type="button"
                              onClick={() => setSelectedJcsValue(item.value)}
                              style={{
                                borderRadius: 8,
                                border: `1px solid ${
                                  selected ? "#6366f1" : "rgba(255,255,255,0.12)"
                                }`,
                                background: selected
                                  ? "rgba(99,102,241,0.15)"
                                  : "rgba(15,23,42,0.35)",
                                color: selected ? "#e0e7ff" : "#cbd5e1",
                                padding: "8px 10px",
                                minWidth: 130,
                                textAlign: "left",
                                cursor: "pointer",
                              }}
                            >
                              <div style={{ fontSize: 12, fontWeight: 800 }}>{item.code}</div>
                              <div style={{ fontSize: 10, color: "#94a3b8", marginTop: 2 }}>{item.label}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {consciousnessMode === "GCS" && (
                <div
                  style={{
                    borderRadius: 10,
                    border: "1px solid rgba(99,102,241,0.25)",
                    background: "rgba(99,102,241,0.08)",
                    padding: 12,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
                    <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 700 }}>グラスゴー・コーマ・スケール</span>
                    <span style={{ fontSize: 24, fontWeight: 800, color: gcsColor }}>
                      GCS: {gcsTotal === null ? "--" : gcsTotal}
                    </span>
                  </div>
                  {["E", "V", "M"].map((key) => (
                    <div key={key} style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 8 }}>
                      <div style={{ minWidth: 70, fontSize: 12, color: "#cbd5e1", fontWeight: 700 }}>
                        {GCS_SCALE[key].label}
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", flex: 1 }}>
                        {GCS_SCALE[key].items.map((item) => {
                          const selected = gcsValues[key] === item.value;
                          return (
                            <button
                              key={item.code}
                              type="button"
                              onClick={() =>
                                setGcsValues((prev) => ({
                                  ...prev,
                                  [key]: item.value,
                                }))
                              }
                              style={{
                                borderRadius: 8,
                                border: `1px solid ${
                                  selected ? "#6366f1" : "rgba(255,255,255,0.12)"
                                }`,
                                background: selected
                                  ? "rgba(99,102,241,0.15)"
                                  : "rgba(15,23,42,0.3)",
                                color: selected ? "#e0e7ff" : "#cbd5e1",
                                padding: "7px 9px",
                                minWidth: 85,
                                textAlign: "left",
                                cursor: "pointer",
                              }}
                            >
                              <div style={{ fontSize: 13, fontWeight: 800 }}>{item.code}</div>
                              <div style={{ fontSize: 9, color: "#94a3b8", marginTop: 2 }}>{item.label}</div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ gridColumn: "1 / -1" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#94a3b8", marginBottom: 6 }}>自由記述</div>
              <textarea
                rows={2}
                value={freeText}
                onChange={(event) => setFreeText(event.target.value)}
                placeholder="バイタル、受傷機転、既往歴など"
                style={{
                  width: "100%",
                  borderRadius: 8,
                  border: "1px solid rgba(255,255,255,0.12)",
                  background: "rgba(255,255,255,0.06)",
                  color: "#f1f5f9",
                  padding: "10px 12px",
                  fontSize: 13,
                  outline: "none",
                  resize: "vertical",
                  minHeight: 56,
                }}
              />
            </div>

            <button
              type="button"
              disabled={!canSearch}
              onClick={handleSearch}
              style={{
                gridColumn: "1 / -1",
                border: "none",
                borderRadius: 10,
                padding: "14px 12px",
                background: canSearch
                  ? "linear-gradient(135deg, #ef4444, #dc2626)"
                  : "rgba(255,255,255,0.06)",
                color: canSearch ? "#fff" : "#64748b",
                fontSize: 13,
                fontWeight: 700,
                cursor: canSearch ? "pointer" : "not-allowed",
                transition: "all 0.2s",
              }}
            >
              {showResults && showEditForm ? "🔄 変更して再検索" : "🔍 搬送先を検索"}
            </button>
          </div>
        </section>
      )}

      {showResults && currentPatient && currentPatient.status === "searching" && (
        <section
          style={{
            position: "sticky",
            top: 64,
            zIndex: 90,
            borderRadius: 12,
            padding: 16,
            background: currentTheme.background,
            border: `1px solid ${currentTheme.border}`,
            animation: currentPatient.remaining < 60 ? "countdown-pulse 1s ease-in-out infinite" : "none",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: currentTheme.text }}>
              ⏱ 相模原ルール発動まで
            </span>
            <span style={{ fontSize: 11, color: "#cbd5e1" }}>{buildPatientSummary(currentPatient)}</span>
          </div>
          <div
            style={{
              textAlign: "center",
              fontSize: 36,
              fontWeight: 900,
              color: currentTheme.text,
              marginBottom: 8,
              letterSpacing: 1,
            }}
          >
            {formatTime(currentPatient.remaining)}
          </div>
          <div
            style={{
              width: "100%",
              height: 6,
              borderRadius: 999,
              background: "rgba(255,255,255,0.1)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${
                  currentPatient.duration > 0
                    ? Math.max(0, Math.min(100, (currentPatient.remaining / currentPatient.duration) * 100))
                    : 0
                }%`,
                height: "100%",
                borderRadius: 999,
                background: currentTheme.progress,
                transition: "width 1s linear",
              }}
            />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
            <button
              type="button"
              onClick={handleOpenEdit}
              style={{
                border: "1px solid rgba(255,255,255,0.18)",
                borderRadius: 8,
                padding: "6px 10px",
                background: "rgba(255,255,255,0.04)",
                color: "#cbd5e1",
                fontSize: 11,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              📝 患者情報を変更
            </button>
          </div>
        </section>
      )}

      {showResults && currentPatient && currentPatient.status === "decided" && (
        <section
          style={{
            borderRadius: 12,
            padding: 16,
            background: "rgba(16,185,129,0.08)",
            border: "1px solid rgba(16,185,129,0.3)",
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 800, color: "#6ee7b7" }}>
            ✅ 搬送先決定: {currentPatient.decidedHospital}
          </div>
          <div style={{ marginTop: 6, fontSize: 12, color: "#cbd5e1" }}>
            所要時間:{" "}
            {currentPatient.decidedAt
              ? `${Math.floor((currentPatient.decidedAt - currentPatient.startedAt) / 60000)}分${
                  Math.floor(((currentPatient.decidedAt - currentPatient.startedAt) % 60000) / 1000)
                }秒`
              : "-"}
          </div>
        </section>
      )}

      {showResults && currentPatient && currentPatient.status === "sagamihara_rule" && (
        <section
          style={{
            borderRadius: 12,
            padding: 16,
            background: "rgba(139,92,246,0.12)",
            border: "1px solid rgba(139,92,246,0.35)",
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 800, color: "#c4b5fd" }}>
            🔷 相模原ルール発動済み: 北里大学病院へ搬送
          </div>
          <div style={{ marginTop: 6, fontSize: 12, color: "#cbd5e1" }}>
            搬送開始時刻: {currentPatient.decidedAt ? new Date(currentPatient.decidedAt).toLocaleTimeString("ja-JP") : "-"}
          </div>
        </section>
      )}

      {showResults && currentPatient && (
        <section
          style={{
            borderRadius: 16,
            padding: 18,
            border: "1px solid rgba(139,92,246,0.35)",
            background: "linear-gradient(135deg, rgba(99,102,241,0.18), rgba(139,92,246,0.08))",
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 800, color: "#e2e8f0", marginBottom: 8 }}>🤖 AI トリアージ判定</div>
          <div style={{ fontSize: 13, color: "#cbd5e1", marginBottom: 6 }}>
            {candidateHospitals.length}件の搬送候補、{excludedHospitals.length}件を除外しました。
          </div>
          <div style={{ fontSize: 11, color: "#a5b4fc" }}>
            判定根拠: {getComplaintById(currentPatient.complaint)?.label || "主訴未設定"}に対して必要診療科・設備・空床・意識レベルを総合評価
          </div>
          {historyCount > 0 && (
            <div style={{ marginTop: 8 }}>
              <button
                type="button"
                onClick={() => setHistoryOpen((prev) => !prev)}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#fcd34d",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                📝 患者情報変更: {historyCount}回 {historyOpen ? "▲" : "▼"}
              </button>
              {historyOpen && (
                <div
                  style={{
                    marginTop: 8,
                    borderRadius: 10,
                    border: "1px solid rgba(255,255,255,0.12)",
                    background: "rgba(15,23,42,0.35)",
                    padding: 10,
                    display: "flex",
                    flexDirection: "column",
                    gap: 6,
                  }}
                >
                  {currentPatient.history.map((item, idx) => (
                    <div key={`${item.timestamp}-${idx}`} style={{ fontSize: 10, color: "#cbd5e1" }}>
                      {new Date(item.timestamp).toLocaleTimeString("ja-JP")} / {getComplaintById(item.complaint)?.label} /{" "}
                      {getSeverityById(item.severity)?.label}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {showResults && currentPatient && (
        <button
          type="button"
          onClick={handleBulkInquiry}
          style={{
            border: "1px solid rgba(245,158,11,0.3)",
            borderRadius: 10,
            padding: "12px 14px",
            background: "rgba(245,158,11,0.1)",
            color: "#fcd34d",
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          📡 候補病院へ一斉照会を送信
        </button>
      )}

      {showResults && currentPatient && (
        <section
          style={{
            borderRadius: 16,
            border: "1px solid rgba(255,255,255,0.08)",
            background: "rgba(255,255,255,0.03)",
            padding: 16,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <h3 style={{ fontSize: 18, fontWeight: 700, color: "#f1f5f9" }}>🏥 搬送候補病院</h3>
          {candidateHospitals.map((hospital) => {
            const expanded = selectedHospital === hospital.id;
            const inquiryState = currentPatient.inquirySent[hospital.id];
            const scoreColor =
              hospital.matchScore >= 80 ? "#10b981" : hospital.matchScore >= 50 ? "#f59e0b" : "#ef4444";
            return (
              <div
                key={hospital.id}
                style={{
                  borderRadius: 14,
                  border: "1px solid rgba(255,255,255,0.1)",
                  background: "rgba(15,23,42,0.5)",
                  padding: 14,
                }}
              >
                <button
                  type="button"
                  onClick={() => setSelectedHospital(expanded ? null : hospital.id)}
                  style={{
                    width: "100%",
                    border: "none",
                    background: "transparent",
                    color: "inherit",
                    textAlign: "left",
                    cursor: "pointer",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 16, fontWeight: 700, color: "#f1f5f9" }}>{hospital.name}</span>
                        <StatusBadge status={hospital.status} />
                        {hospital.isHub && (
                          <span
                            style={{
                              padding: "2px 8px",
                              borderRadius: 6,
                              background: "rgba(139,92,246,0.2)",
                              color: "#c4b5fd",
                              fontSize: 10,
                              fontWeight: 700,
                            }}
                          >
                            中核拠点
                          </span>
                        )}
                      </div>
                      <div style={{ marginTop: 4, fontSize: 11, color: "#94a3b8" }}>
                        {hospital.level} / <TimeAgo date={hospital.lastUpdate} />
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 28, fontWeight: 800, color: scoreColor }}>{hospital.matchScore}</div>
                      <div style={{ fontSize: 10, color: "#64748b", fontWeight: 700 }}>適合スコア</div>
                    </div>
                  </div>
                  {hospital.reason && (
                    <div style={{ marginTop: 8, fontSize: 11, color: "#fcd34d", fontWeight: 600 }}>
                      理由: {hospital.reason}
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                    {hospital.tags.map((tag) => (
                      <Tag key={tag} label={tag} />
                    ))}
                  </div>
                </button>

                {expanded && (
                  <div style={{ marginTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 12 }}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                        gap: 8,
                        marginBottom: 10,
                      }}
                    >
                      {hospital.duty.map((item, idx) => (
                        <div
                          key={`${item.dept}-${idx}`}
                          style={{
                            borderRadius: 8,
                            border: "1px solid rgba(255,255,255,0.08)",
                            background: "rgba(255,255,255,0.02)",
                            padding: 8,
                          }}
                        >
                          <div style={{ fontSize: 12, color: "#e2e8f0", fontWeight: 700 }}>{item.dept}</div>
                          <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>
                            {item.doctor} / {item.type}
                          </div>
                          <div
                            style={{
                              marginTop: 4,
                              fontSize: 10,
                              color: item.available ? "#6ee7b7" : "#fca5a5",
                              fontWeight: 700,
                            }}
                          >
                            {item.available ? "対応可" : "対応不可"}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                      <Tag label={`CT: ${hospital.equipment.ct}`} />
                      <Tag label={`MRI: ${hospital.equipment.mri}`} />
                      <Tag label={`手術室: ${hospital.equipment.op}`} />
                      <Tag label={`ICU: ${hospital.equipment.icu}`} />
                      <Tag label={`空床: ${hospital.beds.available}/${hospital.beds.total}`} />
                    </div>

                    {!inquiryState && (
                      <button
                        type="button"
                        onClick={() => sendInquiryToHospital(hospital.id)}
                        style={{
                          border: "none",
                          borderRadius: 8,
                          padding: "10px 12px",
                          background: "linear-gradient(135deg, #1d4ed8, #3b82f6)",
                          color: "#fff",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        📡 受入照会を送信
                      </button>
                    )}
                    {inquiryState === true && (
                      <div
                        style={{
                          borderRadius: 8,
                          padding: "10px 12px",
                          background: "rgba(245,158,11,0.16)",
                          color: "#fcd34d",
                          fontSize: 12,
                          fontWeight: 700,
                          display: "inline-block",
                        }}
                      >
                        ⏳ 照会中...
                      </div>
                    )}
                    {inquiryState === "responded" && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <div
                          style={{
                            borderRadius: 8,
                            padding: "10px 12px",
                            background: "linear-gradient(135deg, rgba(5,150,105,0.35), rgba(16,185,129,0.2))",
                            color: "#6ee7b7",
                            fontSize: 12,
                            fontWeight: 700,
                            display: "inline-block",
                          }}
                        >
                          ✅ 受入可の回答あり
                        </div>
                        {currentPatient.status === "searching" && (
                          <button
                            type="button"
                            onClick={() => decideHospital(hospital.name)}
                            style={{
                              border: "none",
                              borderRadius: 8,
                              padding: "10px 12px",
                              background: "linear-gradient(135deg, #059669, #10b981)",
                              color: "#fff",
                              fontSize: 12,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            ✅ 搬送先決定
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {candidateHospitals.length === 0 && (
            <div
              style={{
                borderRadius: 12,
                border: "1px dashed rgba(255,255,255,0.15)",
                padding: 14,
                color: "#94a3b8",
                fontSize: 12,
              }}
            >
              候補病院が見つかりませんでした。相模原ルール発動を検討してください。
            </div>
          )}
        </section>
      )}

      {showResults && currentPatient && (
        <section
          style={{
            borderRadius: 16,
            border: "1px solid rgba(239,68,68,0.25)",
            background: "rgba(239,68,68,0.08)",
            padding: 16,
          }}
        >
          <h3 style={{ fontSize: 16, fontWeight: 700, color: "#fca5a5", marginBottom: 10 }}>
            ❌ AI除外判定（{excludedHospitals.length}件）
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {excludedHospitals.map((hospital) => (
              <div
                key={hospital.id}
                style={{
                  opacity: 0.6,
                  borderRadius: 10,
                  border: "1px solid rgba(239,68,68,0.28)",
                  background: "rgba(127,29,29,0.35)",
                  padding: "10px 12px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: "#fecaca" }}>{hospital.name}</span>
                  <StatusBadge status={hospital.status} size="small" />
                </div>
                <div style={{ marginTop: 4, fontSize: 11, color: "#fca5a5" }}>除外理由: {hospital.reason || "判定除外"}</div>
              </div>
            ))}
            {excludedHospitals.length === 0 && (
              <div style={{ fontSize: 12, color: "#94a3b8" }}>除外病院はありません。</div>
            )}
          </div>
        </section>
      )}

      {showResults && currentPatient && currentPatient.severity === "critical" && (
        <section
          style={{
            borderRadius: 16,
            border: "1px solid rgba(139,92,246,0.35)",
            background: "linear-gradient(135deg, rgba(124,58,237,0.18), rgba(99,102,241,0.12))",
            padding: 18,
          }}
        >
          <div style={{ fontSize: 16, fontWeight: 800, color: "#ddd6fe", marginBottom: 8 }}>
            🔷 相模原ルール発動
          </div>
          <div style={{ fontSize: 12, color: "#cbd5e1", lineHeight: 1.6, marginBottom: 12 }}>
            搬送先が確定しない場合は北里大学病院が一時受入を行い、病態安定後に二次当番病院への再搬送を行います。
          </div>
          <button
            type="button"
            onClick={startSagamiharaRule}
            style={{
              border: "none",
              borderRadius: 10,
              padding: "11px 14px",
              background: "linear-gradient(135deg, #7c3aed, #8b5cf6)",
              color: "#fff",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            🚨 北里一時受入を要請
          </button>
        </section>
      )}

      {showResults && currentPatient && currentPatient.remaining <= 0 && currentPatient.status === "searching" && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            zIndex: 200,
            background: "rgba(15,23,42,0.95)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            animation: "overlay-fade-in 0.25s ease-out",
            padding: 16,
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 500,
              borderRadius: 20,
              border: "2px solid rgba(239,68,68,0.4)",
              background: "rgba(239,68,68,0.1)",
              padding: 40,
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: 48, marginBottom: 10 }}>⚠️</div>
            <div style={{ fontSize: 28, fontWeight: 900, color: "#fca5a5", marginBottom: 8 }}>相模原ルール発動</div>
            <div style={{ fontSize: 16, color: "#e2e8f0", marginBottom: 12 }}>
              北里大学病院 救命救急センターへ搬送
            </div>
            <div style={{ fontSize: 12, color: "#cbd5e1", marginBottom: 20 }}>{buildPatientSummary(currentPatient)}</div>
            <div style={{ display: "flex", justifyContent: "center", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={startSagamiharaRule}
                style={{
                  border: "none",
                  borderRadius: 10,
                  padding: "11px 14px",
                  background: "linear-gradient(135deg, #7c3aed, #8b5cf6)",
                  color: "#fff",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                🚨 搬送を開始
              </button>
              <button
                type="button"
                onClick={extendCountdown}
                disabled={currentPatient.extensionCount >= MAX_EXTENSIONS}
                style={{
                  border: "1px solid rgba(255,255,255,0.15)",
                  borderRadius: 10,
                  padding: "11px 14px",
                  background: "rgba(255,255,255,0.1)",
                  color: currentPatient.extensionCount >= MAX_EXTENSIONS ? "#64748b" : "#94a3b8",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: currentPatient.extensionCount >= MAX_EXTENSIONS ? "not-allowed" : "pointer",
                }}
              >
                {currentPatient.extensionCount >= MAX_EXTENSIONS
                  ? `延長上限（${MAX_EXTENSIONS}回）に達しました`
                  : "延長（＋5分）"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HospitalView({ hospitals, setHospitals }) {
  const [selectedHospitalId, setSelectedHospitalId] = useState("kitasato");
  const [incomingInquiries, setIncomingInquiries] = useState([
    {
      id: "inq1",
      time: "23:42",
      ems: "相模原消防 救急1号",
      complaint: "胸痛",
      severity: "中等症",
      age: "72歳男性",
      vitals: "BP 160/95, HR 88, SpO2 96%",
      status: "pending",
    },
    {
      id: "inq2",
      time: "23:38",
      ems: "相模原消防 救急3号",
      complaint: "転倒・大腿骨骨折疑い",
      severity: "中等症",
      age: "81歳女性",
      vitals: "BP 130/80, HR 76, SpO2 98%",
      status: "accepted",
    },
  ]);

  const selectedHospital = hospitals.find((hospital) => hospital.id === selectedHospitalId) || hospitals[0];

  const updateHospital = useCallback(
    (hospitalId, updater) => {
      setHospitals((prev) =>
        prev.map((hospital) => {
          if (hospital.id !== hospitalId) return hospital;
          return {
            ...updater(hospital),
            lastUpdate: new Date().toISOString(),
          };
        }),
      );
    },
    [setHospitals],
  );

  const pendingCount = incomingInquiries.filter((item) => item.status === "pending").length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section
        style={{
          display: "flex",
          gap: 8,
          overflowX: "auto",
          whiteSpace: "nowrap",
          paddingBottom: 2,
        }}
      >
        {hospitals.map((hospital) => {
          const selected = hospital.id === selectedHospitalId;
          return (
            <button
              key={hospital.id}
              type="button"
              onClick={() => setSelectedHospitalId(hospital.id)}
              style={{
                borderRadius: 10,
                border: `1px solid ${selected ? "#6366f1" : "rgba(255,255,255,0.08)"}`,
                background: selected ? "rgba(99,102,241,0.15)" : "rgba(255,255,255,0.03)",
                color: selected ? "#e2e8f0" : "#94a3b8",
                padding: "9px 12px",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                transition: "all 0.2s",
              }}
            >
              {hospital.name}
            </button>
          );
        })}
      </section>

      {selectedHospital && (
        <section
          style={{
            borderRadius: 16,
            border: "1px solid rgba(255,255,255,0.08)",
            background: "rgba(255,255,255,0.03)",
            padding: 24,
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
            <div>
              <div style={{ fontSize: 22, fontWeight: 800, color: "#f1f5f9", marginBottom: 4 }}>
                {selectedHospital.name}
              </div>
              <div style={{ fontSize: 12, color: "#94a3b8", fontWeight: 600 }}>
                {selectedHospital.level}
                {selectedHospital.isHub ? " / 相模原ルール中核拠点" : ""}
              </div>
            </div>
            <TimeAgo date={selectedHospital.lastUpdate} />
          </div>

          <div style={{ marginTop: 18 }}>
            <div style={{ fontSize: 12, color: "#94a3b8", fontWeight: 600, marginBottom: 8 }}>受入ステータス</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {[
                { id: "available", label: "受入可", background: "linear-gradient(135deg, #059669, #10b981)" },
                { id: "conditional", label: "条件付可", background: "linear-gradient(135deg, #d97706, #f59e0b)" },
                { id: "unavailable", label: "受入不可", background: "linear-gradient(135deg, #dc2626, #ef4444)" },
              ].map((item) => {
                const selected = selectedHospital.status === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      updateHospital(selectedHospital.id, (hospital) => ({
                        ...hospital,
                        status: item.id,
                      }))
                    }
                    style={{
                      flex: 1,
                      minWidth: 120,
                      borderRadius: 9,
                      border: selected ? "none" : "1px solid rgba(255,255,255,0.1)",
                      background: selected ? item.background : "rgba(255,255,255,0.04)",
                      color: selected ? "#fff" : "#94a3b8",
                      padding: "10px 12px",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ marginTop: 18 }}>
            <div style={{ fontSize: 12, color: "#94a3b8", fontWeight: 600, marginBottom: 8 }}>設備稼働状況</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
              {[
                { key: "ct", label: "CT", options: ["稼働中", "待ち15分", "待ち30分", "停止中"] },
                { key: "mri", label: "MRI", options: ["稼働中", "待ち15分", "待ち30分", "停止中"] },
                { key: "op", label: "手術室", options: ["1室使用可", "2室使用可", "使用不可"] },
                { key: "icu", label: "ICU", options: ["残3床", "残2床", "残1床", "満床", "なし"] },
              ].map((field) => (
                <div key={field.key}>
                  <div style={{ fontSize: 11, color: "#94a3b8", marginBottom: 4 }}>{field.label}</div>
                  <select
                    value={selectedHospital.equipment[field.key]}
                    onChange={(event) =>
                      updateHospital(selectedHospital.id, (hospital) => ({
                        ...hospital,
                        equipment: {
                          ...hospital.equipment,
                          [field.key]: event.target.value,
                        },
                      }))
                    }
                    style={{
                      width: "100%",
                      borderRadius: 8,
                      border: "1px solid rgba(255,255,255,0.12)",
                      background: "rgba(255,255,255,0.06)",
                      color: "#f1f5f9",
                      padding: "9px 10px",
                      fontSize: 12,
                      outline: "none",
                    }}
                  >
                    {field.options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 18 }}>
            <div style={{ fontSize: 12, color: "#94a3b8", fontWeight: 600, marginBottom: 8 }}>空床管理</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              {[0, 1, 2, 3, 4, 5].map((value) => {
                const selected = selectedHospital.beds.available === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() =>
                      updateHospital(selectedHospital.id, (hospital) => ({
                        ...hospital,
                        beds: {
                          ...hospital.beds,
                          available: value,
                        },
                      }))
                    }
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 8,
                      border: `1px solid ${selected ? "#6366f1" : "rgba(255,255,255,0.12)"}`,
                      background: selected ? "rgba(99,102,241,0.2)" : "rgba(255,255,255,0.04)",
                      color: selected ? "#c4b5fd" : "#94a3b8",
                      fontSize: 13,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {value}
                  </button>
                );
              })}
              <span style={{ fontSize: 13, color: "#94a3b8", fontWeight: 600 }}>
                / {selectedHospital.beds.total}床
              </span>
            </div>
          </div>

          <div style={{ marginTop: 18 }}>
            <div style={{ fontSize: 12, color: "#94a3b8", fontWeight: 600, marginBottom: 8 }}>当直体制管理</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {selectedHospital.duty.map((item, index) => (
                <div
                  key={`${item.dept}-${index}`}
                  style={{
                    borderRadius: 10,
                    border: "1px solid rgba(255,255,255,0.08)",
                    background: "rgba(255,255,255,0.02)",
                    padding: "10px 12px",
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                    alignItems: "center",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, color: "#f1f5f9", fontWeight: 700 }}>{item.dept}</div>
                    <div style={{ marginTop: 2, fontSize: 11, color: "#94a3b8" }}>{item.doctor}</div>
                    <span
                      style={{
                        marginTop: 4,
                        display: "inline-block",
                        borderRadius: 6,
                        padding: "2px 6px",
                        fontSize: 10,
                        fontWeight: 700,
                        background:
                          item.type === "院内" ? "rgba(16,185,129,0.2)" : "rgba(245,158,11,0.2)",
                        color: item.type === "院内" ? "#6ee7b7" : "#fcd34d",
                      }}
                    >
                      {item.type}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateHospital(selectedHospital.id, (hospital) => ({
                        ...hospital,
                        duty: hospital.duty.map((dutyItem, dutyIndex) =>
                          dutyIndex === index ? { ...dutyItem, available: !dutyItem.available } : dutyItem,
                        ),
                      }))
                    }
                    style={{
                      border: "none",
                      borderRadius: 8,
                      padding: "8px 12px",
                      background: item.available ? "rgba(16,185,129,0.2)" : "rgba(239,68,68,0.2)",
                      color: item.available ? "#6ee7b7" : "#fca5a5",
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    {item.available ? "対応可" : "対応不可"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section
        style={{
          borderRadius: 16,
          border: "1px solid rgba(255,255,255,0.08)",
          background: "rgba(255,255,255,0.03)",
          padding: 16,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700, color: "#f1f5f9" }}>📨 受入照会（受信）</h3>
          <span
            style={{
              borderRadius: 999,
              padding: "3px 9px",
              background: "rgba(239,68,68,0.2)",
              color: "#fca5a5",
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            未対応 {pendingCount}
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {incomingInquiries.map((inquiry) => {
            const statusStyles = {
              pending: {
                background: "rgba(245,158,11,0.12)",
                border: "1px solid rgba(245,158,11,0.3)",
                text: "#fcd34d",
              },
              accepted: {
                background: "rgba(16,185,129,0.12)",
                border: "1px solid rgba(16,185,129,0.3)",
                text: "#6ee7b7",
              },
              conditional: {
                background: "rgba(245,158,11,0.12)",
                border: "1px solid rgba(245,158,11,0.3)",
                text: "#fcd34d",
              },
              rejected: {
                background: "rgba(239,68,68,0.12)",
                border: "1px solid rgba(239,68,68,0.3)",
                text: "#fca5a5",
              },
            };
            const ui = statusStyles[inquiry.status];
            return (
              <div key={inquiry.id} style={{ borderRadius: 12, padding: 12, background: ui.background, border: ui.border }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#f1f5f9" }}>
                      {inquiry.time} / {inquiry.ems}
                    </div>
                    <div style={{ marginTop: 4, fontSize: 12, color: "#cbd5e1" }}>
                      {inquiry.complaint} / {inquiry.severity} / {inquiry.age}
                    </div>
                    <div style={{ marginTop: 3, fontSize: 11, color: "#94a3b8" }}>{inquiry.vitals}</div>
                  </div>
                </div>
                {inquiry.status === "pending" && (
                  <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() =>
                        setIncomingInquiries((prev) =>
                          prev.map((item) => (item.id === inquiry.id ? { ...item, status: "accepted" } : item)),
                        )
                      }
                      style={{
                        border: "none",
                        borderRadius: 8,
                        padding: "8px 10px",
                        background: "rgba(16,185,129,0.25)",
                        color: "#6ee7b7",
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      受入可
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setIncomingInquiries((prev) =>
                          prev.map((item) => (item.id === inquiry.id ? { ...item, status: "conditional" } : item)),
                        )
                      }
                      style={{
                        border: "none",
                        borderRadius: 8,
                        padding: "8px 10px",
                        background: "rgba(245,158,11,0.25)",
                        color: "#fcd34d",
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      条件付可
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setIncomingInquiries((prev) =>
                          prev.map((item) => (item.id === inquiry.id ? { ...item, status: "rejected" } : item)),
                        )
                      }
                      style={{
                        border: "none",
                        borderRadius: 8,
                        padding: "8px 10px",
                        background: "rgba(239,68,68,0.25)",
                        color: "#fca5a5",
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      受入不可
                    </button>
                  </div>
                )}
                {inquiry.status === "accepted" && (
                  <div style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: "#6ee7b7" }}>
                    ✅ 受入可と回答済み
                  </div>
                )}
                {inquiry.status === "conditional" && (
                  <div style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: "#fcd34d" }}>
                    ⚠ 条件付可と回答済み
                  </div>
                )}
                {inquiry.status === "rejected" && (
                  <div style={{ marginTop: 8, fontSize: 12, fontWeight: 700, color: "#fca5a5" }}>
                    ❌ 受入不可と回答済み
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export default function SagamiharaRuleDX() {
  const [view, setView] = useState("ems");
  const [hospitals, setHospitals] = useState(() => createInitialHospitals());

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#0b0f1a",
        color: "#f1f5f9",
        fontFamily: "'Noto Sans JP', 'SF Pro Display', -apple-system, sans-serif",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700;800;900&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        select option { background: #1e293b; color: #f1f5f9; }
        textarea::placeholder { color: #475569; }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 3px; }

        @keyframes countdown-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.7; }
        }

        @keyframes overlay-fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
      `}</style>

      <AppHeader view={view} setView={setView} />

      <main style={{ width: "100%", maxWidth: 1260, margin: "0 auto", padding: "16px 14px 28px", flex: 1 }}>
        {view === "ems" ? (
          <EMSView hospitals={hospitals} />
        ) : (
          <HospitalView hospitals={hospitals} setHospitals={setHospitals} />
        )}
      </main>

      <footer
        style={{
          borderTop: "1px solid rgba(255,255,255,0.05)",
          textAlign: "center",
          padding: "10px 12px 12px",
        }}
      >
        <div style={{ fontSize: 11, color: "#334155", fontWeight: 600 }}>
          相模原ルール DX Prototype v0.2 — Powered by Mediforma
        </div>
        <div style={{ marginTop: 4, fontSize: 10, color: "#1e293b", fontWeight: 600 }}>
          ※ これはプロトタイプです。実際の救急搬送判断には使用しないでください。
        </div>
      </footer>
    </div>
  );
}
