import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import {
  Calendar,
  Button,
  Modal,
  Form,
  Input,
  TimePicker,
  Select,
  Table,
  Badge,
  Card,
  Space,
  message,
  Tag,
  Popconfirm,
  Tabs,
  Switch,
  InputNumber,
  Typography,
  Layout,
  DatePicker,
  Spin,
  Tooltip,
} from "antd";
import {
  PlusOutlined,
  DeleteOutlined,
  EditOutlined,
  UserOutlined,
  LogoutOutlined,
  CalendarOutlined,
  ReloadOutlined,
  PhoneOutlined,
  DollarOutlined,
  ClockCircleOutlined,
  LoadingOutlined,
  InfoCircleOutlined,
  UpOutlined,
  DownOutlined,
  LeftOutlined,
  RightOutlined,
  CheckCircleFilled,
  CloseCircleFilled,
} from "@ant-design/icons";
import dayjs from "dayjs";
import isoWeek from "dayjs/plugin/isoWeek";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import "antd/dist/reset.css";

dayjs.extend(isoWeek);
dayjs.extend(customParseFormat);

const DAY_NAMES = {
  1: "E Hënë",
  2: "E Martë",
  3: "E Mërkurë",
  4: "E Enjte",
  5: "E Premte",
  6: "E Shtunë",
  7: "E Diel",
};

const MOBILE_BREAKPOINT = 768;
const TIME_MINUTE_STEP = 30;

const DEFAULT_STADIUM_HOURS = [
  "18:00",
  "19:00",
  "20:00",
  "21:00",
  "22:00",
  "23:00",
  "00:00",
];
const DEFAULT_HOURS_SET = new Set(DEFAULT_STADIUM_HOURS);

const ALL_VALID_HOURS = Array.from({ length: 48 }, (_, i) => {
  const hour = Math.floor(i / 2);
  const min = i % 2 === 0 ? "00" : "30";
  return `${String(hour).padStart(2, "0")}:${min}`;
});

const VALID_HOURS_SET = new Set(ALL_VALID_HOURS);

const DISABLED_HOURS = [];

const MAX_PAST_DAYS = 1;
const MAX_FUTURE_DAYS = 7;

const GRADIENT = "linear-gradient(135deg, #667eea 0%, #764ba2 100%)";
const HEADER_GRADIENT = "linear-gradient(135deg, #1e3c72 0%, #2a5298 100%)";

const styleSheet = `
  @media (max-width: ${MOBILE_BREAKPOINT}px) {
    .ant-picker-calendar { font-size: 12px; }
    .ant-picker-calendar-header { padding: 8px 12px !important; }
    .ant-picker-cell { padding: 2px !important; }
    .ant-card-head-title { font-size: 16px !important; padding: 12px 0 !important; }
    .ant-table { font-size: 13px; }
    .ant-tabs-nav { margin-bottom: 12px !important; }
    .ant-tabs-tab { padding: 8px 12px !important; font-size: 13px !important; }
    .ant-card-extra { margin-left: 8px !important; }
    .ant-card-body { padding: 12px !important; }
  }
  .hour-slot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 16px;
    border-radius: 8px;
    margin-bottom: 6px;
    border: 1.5px solid transparent;
    transition: box-shadow 0.2s;
  }
  .hour-slot.free { background: #f6ffed; border-color: #b7eb8f; }
  .hour-slot.taken { background: #fff2f0; border-color: #ffccc7; }
  .hour-slot.regular { background: #e6f4ff; border-color: #91caff; }
  .hour-slot:hover { box-shadow: 0 2px 8px rgba(0,0,0,0.1); }
`;

if (typeof document !== "undefined") {
  const el = document.createElement("style");
  el.textContent = styleSheet;
  document.head.appendChild(el);
}

import {
  database,
  ref,
  onValue,
  set,
  remove,
  update,
  push,
  get,
  getAuth,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  setPersistence,
  browserSessionPersistence,
} from "./localDb";

const { Title, Text } = Typography;
const { Header, Content, Footer } = Layout;
const { Option } = Select;
const auth = getAuth();
setPersistence(auth, browserSessionPersistence).catch((err) =>
  console.error("Auth persistence error", err),
);

const log = {
  info: (msg, data) => console.info(`[StadiumAdmin] ${msg}`, data ?? ""),
  warn: (msg, data) => console.warn(`[StadiumAdmin] ${msg}`, data ?? ""),
  error: (msg, err) => console.error(`[StadiumAdmin] ${msg}`, err ?? ""),
};

const validatePhone = (_, value) => {
  if (!value) return Promise.resolve();
  try {
    const parsed = parsePhoneNumberFromString(value, "MK");
    if (parsed?.isValid()) return Promise.resolve();
  } catch {}
  return Promise.reject(new Error("Numër telefoni i pavlefshëm"));
};

const validateStadiumHour = (_, value) => {
  if (!value) return Promise.resolve();
  const timeStr = value.format("HH:mm");
  if (VALID_HOURS_SET.has(timeStr)) return Promise.resolve();
  return Promise.reject(
    new Error(`Ora duhet të jetë në hapa 30-minutësh (p.sh. 14:00, 14:30)`),
  );
};

const DISABLED_TIME_CONFIG = {
  disabledHours: () => DISABLED_HOURS,
  disabledMinutes: (hour) => {
    return Array.from({ length: 60 }, (_, m) => m).filter(
      (m) => m !== 0 && m !== 30,
    );
  },
};

function useWindowWidth() {
  const [width, setWidth] = useState(
    typeof window !== "undefined" ? window.innerWidth : 1024,
  );
  useEffect(() => {
    let t;
    let isMounted = true;
    const fn = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        if (isMounted) setWidth(window.innerWidth);
      }, 100);
    };
    window.addEventListener("resize", fn);
    return () => {
      isMounted = false;
      clearTimeout(t);
      window.removeEventListener("resize", fn);
    };
  }, []);
  return width;
}

function ModalActions({ onCancel, isEditing }) {
  return (
    <Space style={{ width: "100%", justifyContent: "flex-end" }}>
      <Button onClick={onCancel}>Anulo</Button>
      <Button
        type="primary"
        htmlType="submit"
        style={{ background: GRADIENT, border: "none" }}
      >
        {isEditing ? "Ruaj" : "Shto"}
      </Button>
    </Space>
  );
}

function CommonFields() {
  return (
    <>
      <Form.Item
        label="Emri i Klientit"
        name="clientName"
        rules={[
          { required: true, message: "Shkruani emrin!" },
          { max: 50, message: "Max 50 karaktere" },
          {
            pattern: /^[a-zA-ZëËçÇ\s]+$/,
            message: "Vetëm shkronja dhe hapësira",
          },
        ]}
      >
        <Input
          prefix={<UserOutlined aria-hidden="true" />}
          placeholder="Emri i klientit"
          autoComplete="name"
        />
      </Form.Item>
      <Form.Item
        label="Telefoni"
        name="phone"
        rules={[{ validator: validatePhone }]}
      >
        <Input
          prefix={<PhoneOutlined aria-hidden="true" />}
          placeholder="+389 XX XXX XXX"
          autoComplete="tel"
          inputMode="tel"
        />
      </Form.Item>
      <Form.Item label="Çmimi (denarë)" name="price">
        <InputNumber
          style={{ width: "100%" }}
          prefix={<DollarOutlined aria-hidden="true" />}
          min={0}
          max={100000}
          step={500}
          aria-label="Çmimi në denarë"
        />
      </Form.Item>
      <Form.Item label="Shënime" name="notes">
        <Input.TextArea rows={2} placeholder="Shënime shtesë (opsionale)" />
      </Form.Item>
    </>
  );
}

const HourSlotView = React.memo(function HourSlotView({
  date,
  reservations,
  onAddAtTime,
  onEdit,
  onDelete,
  isMobile,
}) {
  const dateStr = date.format("YYYY-MM-DD");

  const resMap = useMemo(() => {
    const m = {};
    reservations.forEach((r) => {
      if (r.date === dateStr) m[r.time] = r;
    });
    return m;
  }, [reservations, dateStr]);

  const visibleHours = useMemo(() => {
    const extraTimes = Object.keys(resMap).filter(
      (t) => !DEFAULT_HOURS_SET.has(t),
    );
    const all = [...DEFAULT_STADIUM_HOURS, ...extraTimes];
    all.sort((a, b) => {
      const toMinutes = (t) => {
        const [h, m] = t.split(":").map(Number);
        return (h < 6 ? h + 24 : h) * 60 + m;
      };
      return toMinutes(a) - toMinutes(b);
    });
    return all;
  }, [resMap]);

  return (
    <div style={{ marginTop: 8 }} role="list" aria-label="Orët e stadiumit">
      {visibleHours.map((hour) => {
        const res = resMap[hour];
        const isTaken = !!res;

        // Determine slot class: regular (blue) > taken (red) > free (green)
        const slotClass = isTaken
          ? res.isGenerated
            ? "regular"
            : "taken"
          : "free";

        return (
          <div
            key={hour}
            className={`hour-slot ${slotClass}`}
            role="listitem"
            aria-label={`${hour} - ${isTaken ? `E zënë nga ${res.clientName}` : "E lirë"}`}
          >
            <Space size={isMobile ? 8 : 12} align="center">
              <Text
                strong
                style={{ fontSize: isMobile ? 14 : 16, minWidth: 52 }}
              >
                {hour}
              </Text>
              {isTaken ? (
                <CloseCircleFilled
                  style={{
                    color: res.isGenerated ? "#1677ff" : "#ff4d4f",
                    fontSize: 16,
                  }}
                  aria-hidden="true"
                />
              ) : (
                <CheckCircleFilled
                  style={{ color: "#52c41a", fontSize: 16 }}
                  aria-hidden="true"
                />
              )}
              {isTaken ? (
                <div>
                  <Text strong style={{ fontSize: isMobile ? 13 : 14 }}>
                    {res.clientName}
                  </Text>
                  {res.phone && (
                    <Text
                      type="secondary"
                      style={{ fontSize: 12, marginLeft: 8 }}
                    >
                      {res.phone}
                    </Text>
                  )}
                  {res.price ? (
                    <Text
                      type="secondary"
                      style={{ fontSize: 12, marginLeft: 8 }}
                    >
                      · {res.price} den
                    </Text>
                  ) : null}
                  <Tag
                    color={res.isGenerated ? "blue" : "green"}
                    style={{ marginLeft: 8, fontSize: 11 }}
                  >
                    {res.isGenerated ? "I rregullt" : "Normal"}
                  </Tag>
                </div>
              ) : (
                <Text type="secondary" style={{ fontSize: isMobile ? 12 : 13 }}>
                  E lirë
                </Text>
              )}
            </Space>

            <Space size="small">
              {isTaken ? (
                <>
                  {!res.isGenerated && (
                    <Tooltip title="Ndrysho">
                      <Button
                        type="link"
                        size="small"
                        icon={<EditOutlined aria-hidden="true" />}
                        aria-label={`Ndrysho rezervimin e ${res.clientName} në ${hour}`}
                        onClick={() => onEdit(res)}
                      />
                    </Tooltip>
                  )}
                  <Popconfirm
                    title="Jeni i sigurt?"
                    onConfirm={() => onDelete(res.id)}
                    okText="Po"
                    cancelText="Jo"
                  >
                    <Tooltip title="Fshi">
                      <Button
                        type="link"
                        danger
                        size="small"
                        icon={<DeleteOutlined aria-hidden="true" />}
                        aria-label={`Fshi rezervimin e ${res.clientName} në ${hour}`}
                      />
                    </Tooltip>
                  </Popconfirm>
                </>
              ) : (
                <Tooltip title="Rezervo këtë orë">
                  <Button
                    type="primary"
                    size="small"
                    icon={<PlusOutlined aria-hidden="true" />}
                    onClick={() => onAddAtTime(hour)}
                    aria-label={`Rezervo orën ${hour}`}
                    style={{ background: GRADIENT, border: "none" }}
                  >
                    {isMobile ? "" : "Rezervo"}
                  </Button>
                </Tooltip>
              )}
            </Space>
          </div>
        );
      })}
    </div>
  );
});

async function cleanupOldReservations() {
  const today = dayjs().format("YYYY-MM-DD");
  if (localStorage.getItem("lastCleanupDate") === today) return;

  try {
    const cutoff = dayjs()
      .subtract(1, "day")
      .startOf("day")
      .format("YYYY-MM-DD");
    const snap = await get(ref(database, "reservations"));
    if (!snap.exists()) return;

    const data = snap.val();
    const toDelete = Object.keys(data).filter(
      (id) => data[id]?.date && data[id].date < cutoff,
    );

    if (toDelete.length) {
      const updates = Object.fromEntries(toDelete.map((id) => [id, null]));
      await update(ref(database, "reservations"), updates);
      log.info(`Cleanup: deleted ${toDelete.length} old reservation(s).`);
    }

    localStorage.setItem("lastCleanupDate", today);
  } catch (err) {
    log.error("Cleanup failed", err);
  }
}

const StadiumAdmin = () => {
  const windowWidth = useWindowWidth();
  const isMobile = windowWidth < MOBILE_BREAKPOINT;

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reservations, setReservations] = useState([]);
  const [regularReservations, setRegularReservations] = useState([]);
  const [isReservationModalVisible, setIsReservationModalVisible] =
    useState(false);
  const [isRegularModalVisible, setIsRegularModalVisible] = useState(false);
  const [editingReservation, setEditingReservation] = useState(null);
  const [editingRegular, setEditingRegular] = useState(null);
  const [selectedDate, setSelectedDate] = useState(dayjs());
  const [calendarVisible, setCalendarVisible] = useState(false);

  const [loginForm] = Form.useForm();
  const [reservationForm] = Form.useForm();
  const [regularForm] = Form.useForm();

  const reservationsRef = useRef(reservations);
  reservationsRef.current = reservations;

  const isGeneratingRef = useRef(false);

  const hasTriggeredGenerationRef = useRef(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setIsAuthenticated(!!user);
      setLoading(false);
      if (user) {
        log.info("User authenticated");
        cleanupOldReservations();
      } else {
        log.info("User logged out");
        hasTriggeredGenerationRef.current = false;
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    const unsubRes = onValue(
      ref(database, "reservations"),
      (snap) => {
        const data = snap.val();
        setReservations(
          data ? Object.keys(data).map((k) => ({ id: k, ...data[k] })) : [],
        );
      },
      (err) => log.error("Reservations listener error", err),
    );
    const unsubReg = onValue(
      ref(database, "regularReservations"),
      (snap) => {
        const data = snap.val();
        setRegularReservations(
          data ? Object.keys(data).map((k) => ({ id: k, ...data[k] })) : [],
        );
      },
      (err) => log.error("Regular reservations listener error", err),
    );
    return () => {
      unsubRes();
      unsubReg();
    };
  }, [isAuthenticated]);

  const generateRegularReservations = useCallback(async () => {
    if (!regularReservations.length) return;
    if (isGeneratingRef.current) {
      log.warn("Generation already in progress, skipping.");
      return;
    }
    isGeneratingRef.current = true;

    try {
      const today = dayjs().startOf("day");
      const endDate = today.add(3, "month");
      const currentReservations = reservationsRef.current;
      const generated = [];

      regularReservations.forEach((regular) => {
        if (!regular.isActive) return;

        let cur = today.isoWeekday(regular.dayOfWeek);
        if (cur.isBefore(today)) {
          cur = cur.add(1, "week");
        }

        while (cur.isBefore(endDate)) {
          const dateStr = cur.format("YYYY-MM-DD");
          if (
            !currentReservations.some(
              (r) => r.date === dateStr && r.time === regular.time,
            )
          ) {
            generated.push({
              date: dateStr,
              time: regular.time,
              clientName: regular.clientName,
              phone: regular.phone,
              price: regular.price,
              notes: regular.notes || "",
              isGenerated: true,
              regularId: regular.id,
            });
          }
          cur = cur.add(1, "week");
        }
      });

      if (!generated.length) {
        message.info("Nuk ka rezervime të gjeneruara.");
        return;
      }

      const dbRef = ref(database, "reservations");
      const updates = Object.fromEntries(
        generated
          .map((res) => [push(dbRef).key, res])
          .filter(([key]) => key != null),
      );
      await update(dbRef, updates);
      log.info(`Generated ${generated.length} regular reservations`);
      message.success(`${generated.length} rezervime të rregullta u gjeneruan`);
    } catch (error) {
      log.error("Generate failed", error);
      message.error("Gabim gjatë gjenerimit");
    } finally {
      isGeneratingRef.current = false;
    }
  }, [regularReservations]);

  useEffect(() => {
    if (!isAuthenticated || !regularReservations.length) return;
    if (hasTriggeredGenerationRef.current) return;

    hasTriggeredGenerationRef.current = true;
    const currentMonth = dayjs().format("YYYY-MM");

    get(ref(database, "meta/lastGeneratedMonth"))
      .then((snap) => {
        const lastGenerated = snap.val();
        if (!lastGenerated || lastGenerated < currentMonth) {
          generateRegularReservations().then(() =>
            set(ref(database, "meta/lastGeneratedMonth"), currentMonth),
          );
        }
      })
      .catch((err) => log.error("meta/lastGeneratedMonth read failed", err));
  }, [isAuthenticated, regularReservations, generateRegularReservations]);

  const handleLogin = useCallback(async (values) => {
    try {
      await signInWithEmailAndPassword(auth, values.email, values.password);
      message.success("Mirë se vini!");
    } catch (err) {
      log.warn("Login failed", err.code);
      message.error("Email ose fjalëkalim i gabuar!");
    }
  }, []);

  const handleLogout = useCallback(async () => {
    await auth.signOut();
    message.info("U shkyçët");
  }, []);

  const getReservationsForDate = useCallback(
    (date) => {
      const dateStr = date.format("YYYY-MM-DD");
      return reservations
        .filter((r) => r.date === dateStr)
        .sort((a, b) => a.time.localeCompare(b.time));
    },
    [reservations],
  );

  const dateCellRender = useCallback(
    (value) => {
      const dayRes = getReservationsForDate(value);
      if (!dayRes.length) return null;
      return (
        <div
          style={{
            fontSize: 11,
            lineHeight: 1.3,
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {dayRes.slice(0, 3).map((res) => (
            <div
              key={res.id}
              style={{
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              <Badge
                status={res.isGenerated ? "processing" : "success"}
                text={`${res.time} - ${res.clientName}`}
              />
            </div>
          ))}
          {dayRes.length > 3 && (
            <Text type="secondary" style={{ fontSize: 10 }}>
              +{dayRes.length - 3} më shumë
            </Text>
          )}
        </div>
      );
    },
    [getReservationsForDate],
  );

  const minDate = useMemo(
    () => dayjs().subtract(MAX_PAST_DAYS, "day").startOf("day"),
    [],
  );
  const maxDate = useMemo(
    () => dayjs().add(MAX_FUTURE_DAYS, "day").startOf("day"),
    [],
  );

  const goToPrevDay = useCallback(() => {
    setSelectedDate((d) => {
      const prev = d.subtract(1, "day");
      return prev.isBefore(minDate) ? d : prev;
    });
  }, [minDate]);

  const goToNextDay = useCallback(() => {
    setSelectedDate((d) => {
      const next = d.add(1, "day");
      return next.isAfter(maxDate) ? d : next;
    });
  }, [maxDate]);

  const selectedDateLabel = useMemo(() => {
    return `${DAY_NAMES[selectedDate.isoWeekday()]}, ${selectedDate.format("DD.MM.YYYY")}`;
  }, [selectedDate]);

  const closeReservationModal = useCallback(() => {
    setIsReservationModalVisible(false);
    setEditingReservation(null);
    reservationForm.resetFields();
  }, [reservationForm]);

  const openAddAtTime = useCallback(
    (hour) => {
      setEditingReservation(null);
      reservationForm.setFieldsValue({
        date: selectedDate,
        time: dayjs(hour, "HH:mm"),
      });
      setIsReservationModalVisible(true);
    },
    [reservationForm, selectedDate],
  );

  const handleReservationSubmit = useCallback(
    async (values) => {
      const dateStr = values.date.format("YYYY-MM-DD");
      const timeStr = values.time.format("HH:mm");
      if (
        reservationsRef.current.some(
          (r) =>
            r.date === dateStr &&
            r.time === timeStr &&
            r.id !== editingReservation?.id,
        )
      ) {
        message.error(`Ka tashmë një rezervim në ${timeStr} për këtë datë.`);
        return;
      }

      const timeMinutes = (t) => {
        const [h, m] = t.split(":").map(Number);
        return (h < 6 ? h + 24 : h) * 60 + m;
      };
      const newMin = timeMinutes(timeStr);
      const overlapping = reservationsRef.current.find(
        (r) =>
          r.date === dateStr &&
          r.id !== editingReservation?.id &&
          Math.abs(timeMinutes(r.time) - newMin) < 60,
      );
      if (overlapping) {
        message.error(
          `Nuk mund të rezervoni ${timeStr} — rezervimi i ${overlapping.clientName} në ${overlapping.time} zgjat 1 orë.`,
        );
        return;
      }

      const data = {
        date: dateStr,
        time: timeStr,
        clientName: values.clientName,
        phone: values.phone || "",
        price: values.price || 0,
        notes: values.notes || "",
        isGenerated: false,
      };
      try {
        if (editingReservation) {
          await set(
            ref(database, `reservations/${editingReservation.id}`),
            data,
          );
        } else {
          await set(push(ref(database, "reservations")), data);
        }
        log.info(
          editingReservation ? "Reservation updated" : "Reservation added",
          data,
        );
        message.success(
          editingReservation ? "Rezervimi u përditësua" : "Rezervimi u shtua",
        );
        closeReservationModal();
      } catch (error) {
        log.error("Save reservation failed", error);
        message.error("Gabim në ruajtjen e rezervimit");
      }
    },
    [editingReservation, closeReservationModal],
  );

  const handleDeleteReservation = useCallback(async (id) => {
    try {
      await remove(ref(database, `reservations/${id}`));
      log.info("Reservation deleted", id);
      message.success("Rezervimi u fshi");
    } catch (error) {
      log.error("Delete reservation failed", error);
      message.error("Gabim në fshirjen e rezervimit");
    }
  }, []);

  const handleEditReservation = useCallback(
    (record) => {
      setEditingReservation(record);
      reservationForm.setFieldsValue({
        date: dayjs(record.date),
        time: dayjs(record.time, "HH:mm"),
        clientName: record.clientName,
        phone: record.phone,
        price: record.price,
        notes: record.notes,
      });
      setIsReservationModalVisible(true);
    },
    [reservationForm],
  );

  const closeRegularModal = useCallback(() => {
    setIsRegularModalVisible(false);
    setEditingRegular(null);
    regularForm.resetFields();
  }, [regularForm]);

  const handleRegularSubmit = useCallback(
    async (values) => {
      const newTime = values.time.format("HH:mm");
      const timeMinutes = (t) => {
        const [h, m] = t.split(":").map(Number);
        return (h < 6 ? h + 24 : h) * 60 + m;
      };
      const newMin = timeMinutes(newTime);
      const overlapping = regularReservations.find(
        (r) =>
          r.dayOfWeek === values.dayOfWeek &&
          r.id !== editingRegular?.id &&
          Math.abs(timeMinutes(r.time) - newMin) < 60,
      );
      if (overlapping) {
        message.error(
          `Nuk mund të rezervoni ${DAY_NAMES[values.dayOfWeek]} në ${newTime} — rezervimi i ${overlapping.clientName} në ${overlapping.time} zgjat 1 orë.`,
        );
        return;
      }
      const data = {
        dayOfWeek: values.dayOfWeek,
        time: newTime,
        clientName: values.clientName,
        phone: values.phone || "",
        price: values.price || 0,
        notes: values.notes || "",
        isActive: values.isActive !== false,
      };
      try {
        if (editingRegular) {
          await set(
            ref(database, `regularReservations/${editingRegular.id}`),
            data,
          );
        } else {
          await set(push(ref(database, "regularReservations")), data);
        }
        log.info(editingRegular ? "Regular updated" : "Regular added", data);
        message.success(
          editingRegular
            ? "Rezervimi i rregullt u përditësua"
            : "Rezervimi i rregullt u shtua",
        );
        closeRegularModal();
      } catch (error) {
        log.error("Save regular reservation failed", error);
        message.error("Gabim në ruajtjen");
      }
    },
    [editingRegular, regularReservations, closeRegularModal],
  );

  const handleDeleteRegular = useCallback(async (id) => {
    try {
      await remove(ref(database, `regularReservations/${id}`));
      const updates = Object.fromEntries(
        reservationsRef.current
          .filter((r) => r.regularId === id)
          .map((r) => [r.id, null]),
      );
      if (Object.keys(updates).length)
        await update(ref(database, "reservations"), updates);
      log.info("Regular reservation deleted", id);
      message.success("Rezervimi i rregullt u fshi");
    } catch (error) {
      log.error("Delete regular failed", error);
      message.error("Gabim në fshirjen");
    }
  }, []);

  const handleEditRegular = useCallback(
    (record) => {
      setEditingRegular(record);
      regularForm.setFieldsValue({
        dayOfWeek: record.dayOfWeek,
        time: dayjs(record.time, "HH:mm"),
        clientName: record.clientName,
        phone: record.phone,
        price: record.price,
        notes: record.notes,
        isActive: record.isActive,
      });
      setIsRegularModalVisible(true);
    },
    [regularForm],
  );

  const futureReservations = useMemo(() => {
    const cutoff = dayjs().subtract(1, "day");
    return reservations.filter((r) => dayjs(r.date).isAfter(cutoff));
  }, [reservations]);

  const gradientBtn = useMemo(
    () => ({ background: GRADIENT, border: "none" }),
    [],
  );
  const btnSize = isMobile ? "small" : "middle";
  const modalWidth = isMobile ? "100%" : 600;
  const modalStyle = isMobile ? { top: 20, maxWidth: "calc(100% - 32px)" } : {};

  const notesRenderer = useCallback(
    (notes) =>
      notes ? (
        <Tooltip title={notes}>
          <InfoCircleOutlined
            style={{ color: "#1677ff", cursor: "pointer" }}
            aria-label={`Shënim: ${notes}`}
          />
        </Tooltip>
      ) : (
        <Text type="secondary" aria-label="Pa shënime">
          —
        </Text>
      ),
    [],
  );

  const disabledDate = useCallback((current) => {
    const today = dayjs().startOf("day");
    return (
      current < today.subtract(MAX_PAST_DAYS, "day") ||
      current > today.add(MAX_FUTURE_DAYS, "day")
    );
  }, []);

  const reservationColumns = useMemo(
    () => [
      {
        title: "Data",
        dataIndex: "date",
        key: "date",
        render: (d) => dayjs(d).format("DD.MM.YYYY"),
        sorter: (a, b) => dayjs(a.date).unix() - dayjs(b.date).unix(),
      },
      {
        title: "Ora",
        dataIndex: "time",
        key: "time",
        sorter: (a, b) => a.time.localeCompare(b.time),
      },
      { title: "Klienti", dataIndex: "clientName", key: "clientName" },
      { title: "Telefoni", dataIndex: "phone", key: "phone" },
      {
        title: "Çmimi",
        dataIndex: "price",
        key: "price",
        render: (p) => `${p} denarë`,
      },
      {
        title: "Lloji",
        key: "type",
        render: (_, r) => (
          <Tag color={r.isGenerated ? "blue" : "green"}>
            {r.isGenerated ? "I rregullt" : "Normal"}
          </Tag>
        ),
      },
      {
        title: "Shënime",
        dataIndex: "notes",
        key: "notes",
        render: notesRenderer,
      },
      {
        title: "Veprime",
        key: "actions",
        render: (_, record) => (
          <Space size="small">
            {!record.isGenerated && (
              <Tooltip title="Ndrysho">
                <Button
                  type="link"
                  icon={<EditOutlined aria-hidden="true" />}
                  aria-label={`Ndrysho rezervimin e ${record.clientName}`}
                  onClick={() => handleEditReservation(record)}
                  size={btnSize}
                />
              </Tooltip>
            )}
            <Popconfirm
              title="Jeni i sigurt?"
              onConfirm={() => handleDeleteReservation(record.id)}
              okText="Po"
              cancelText="Jo"
            >
              <Tooltip title="Fshi">
                <Button
                  type="link"
                  danger
                  icon={<DeleteOutlined aria-hidden="true" />}
                  aria-label={`Fshi rezervimin e ${record.clientName}`}
                  size={btnSize}
                />
              </Tooltip>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    [btnSize, notesRenderer, handleEditReservation, handleDeleteReservation],
  );

  const regularColumns = useMemo(
    () => [
      {
        title: "Dita",
        dataIndex: "dayOfWeek",
        key: "dayOfWeek",
        render: (d) => DAY_NAMES[d],
        sorter: (a, b) => a.dayOfWeek - b.dayOfWeek,
      },
      { title: "Ora", dataIndex: "time", key: "time" },
      { title: "Klienti", dataIndex: "clientName", key: "clientName" },
      { title: "Telefoni", dataIndex: "phone", key: "phone" },
      {
        title: "Çmimi",
        dataIndex: "price",
        key: "price",
        render: (p) => `${p} denarë`,
      },
      {
        title: "Aktiv",
        dataIndex: "isActive",
        key: "isActive",
        render: (v) => (
          <Tag color={v ? "success" : "default"}>{v ? "Po" : "Jo"}</Tag>
        ),
      },
      {
        title: "Shënime",
        dataIndex: "notes",
        key: "notes",
        render: notesRenderer,
      },
      {
        title: "Veprime",
        key: "actions",
        render: (_, record) => (
          <Space size="small">
            <Tooltip title="Ndrysho">
              <Button
                type="link"
                icon={<EditOutlined aria-hidden="true" />}
                aria-label={`Ndrysho rezervimin e rregullt të ${record.clientName}`}
                onClick={() => handleEditRegular(record)}
                size={btnSize}
              />
            </Tooltip>
            <Popconfirm
              title="Jeni i sigurt? Kjo do t'i fshijë të gjitha rezervimet e gjeneruara."
              onConfirm={() => handleDeleteRegular(record.id)}
              okText="Po"
              cancelText="Jo"
            >
              <Tooltip title="Fshi">
                <Button
                  type="link"
                  danger
                  icon={<DeleteOutlined aria-hidden="true" />}
                  aria-label={`Fshi rezervimin e rregullt të ${record.clientName}`}
                  size={btnSize}
                />
              </Tooltip>
            </Popconfirm>
          </Space>
        ),
      },
    ],
    [btnSize, notesRenderer, handleEditRegular, handleDeleteRegular],
  );

  const calendarHeader = useCallback(
    ({ value, onChange }) => (
      <div
        style={{
          padding: "10px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Select
          value={value.month()}
          onChange={(m) => onChange(value.month(m))}
          style={{ width: 150 }}
          aria-label="Zgjidhni muajin"
        >
          {Array.from({ length: 12 }, (_, i) => (
            <Select.Option key={i} value={i}>
              {dayjs().month(i).format("MMMM")}
            </Select.Option>
          ))}
        </Select>
        <Space>
          <Button
            onClick={() => onChange(value.subtract(1, "month"))}
            aria-label="Muaji i mëparshëm"
          >
            ‹
          </Button>
          <Button
            onClick={() => onChange(value.add(1, "month"))}
            aria-label="Muaji i ardhshëm"
          >
            ›
          </Button>
        </Space>
      </div>
    ),
    [],
  );

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Duke u ngarkuar..."
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: HEADER_GRADIENT,
        }}
      >
        <Spin
          indicator={
            <LoadingOutlined style={{ fontSize: 48, color: "white" }} spin />
          }
        />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: HEADER_GRADIENT,
        }}
        aria-label="Faqja e hyrjes"
      >
        <Card
          style={{
            width: 400,
            boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
            borderRadius: 16,
          }}
        >
          <div style={{ textAlign: "center", marginBottom: 32 }}>
            <div
              role="img"
              aria-label="Logo e Stadiumit Demo"
              style={{
                width: 80,
                height: 80,
                margin: "0 auto 20px",
                background: GRADIENT,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 36,
              }}
            >
              ⚽
            </div>
            <Title
              level={1}
              style={{ margin: 0, color: "#1e3c72", fontSize: 28 }}
            >
              Stadium Demo
            </Title>
            <Text type="secondary">Rezervime</Text>
          </div>
          <Form
            form={loginForm}
            onFinish={handleLogin}
            layout="vertical"
            noValidate
          >
            <Form.Item
              label="Email"
              name="email"
              rules={[
                { required: true, message: "Vendosni emailin!" },
                { type: "email", message: "Email i pavlefshëm!" },
              ]}
            >
              <Input
                size="large"
                placeholder="Vendosni emailin"
                prefix={<UserOutlined aria-hidden="true" />}
                autoComplete="email"
                inputMode="email"
              />
            </Form.Item>
            <Form.Item
              label="Fjalëkalimi"
              name="password"
              rules={[{ required: true, message: "Vendosni fjalëkalimin!" }]}
            >
              <Input.Password
                size="large"
                placeholder="Vendosni fjalëkalimin"
                autoComplete="current-password"
              />
            </Form.Item>
            <Form.Item>
              <Button
                type="primary"
                htmlType="submit"
                size="large"
                block
                style={{
                  background: GRADIENT,
                  border: "none",
                  height: 48,
                  fontSize: 16,
                  fontWeight: 500,
                }}
              >
                Kyçu
              </Button>
            </Form.Item>
          </Form>
        </Card>
      </main>
    );
  }

  return (
    <Layout style={{ minHeight: "100vh", background: "#f5f7fa" }}>
      <Header
        role="banner"
        style={{
          background: HEADER_GRADIENT,
          padding: isMobile ? "0 12px" : "0 24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
          height: "auto",
          minHeight: 64,
          flexWrap: "wrap",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: isMobile ? "8px 0" : 0,
          }}
        >
          <span
            role="img"
            aria-label="Logo"
            style={{ fontSize: isMobile ? 24 : 28 }}
          >
            ⚽
          </span>
          <Title
            level={2}
            style={{ margin: 0, color: "white", fontSize: isMobile ? 18 : 22 }}
          >
            Stadium Demo
          </Title>
        </div>
        <Button
          icon={<LogoutOutlined aria-hidden="true" />}
          onClick={handleLogout}
          aria-label="Shkyçu nga llogaria"
          style={{
            background: "rgba(255,255,255,0.2)",
            border: "none",
            color: "white",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <span>Shkyçu</span>
        </Button>
      </Header>

      <Content
        role="main"
        style={{
          padding: isMobile ? 12 : 24,
          maxWidth: "100%",
          overflow: "hidden",
        }}
      >
        <Tabs
          defaultActiveKey="calendar"
          size="large"
          items={[
            {
              key: "calendar",
              label: (
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <CalendarOutlined aria-hidden="true" />
                  <span>Kalendari</span>
                </span>
              ),
              children: (
                <div>
                  <Card
                    style={{ marginBottom: 16 }}
                    title={
                      <span>
                        <CalendarOutlined
                          aria-hidden="true"
                          style={{ marginRight: 8 }}
                        />
                        Kalendari
                      </span>
                    }
                    extra={
                      <Space wrap>
                        <Button
                          icon={
                            calendarVisible ? (
                              <UpOutlined aria-hidden="true" />
                            ) : (
                              <DownOutlined aria-hidden="true" />
                            )
                          }
                          onClick={() => setCalendarVisible((v) => !v)}
                          aria-expanded={calendarVisible}
                          aria-controls="calendar-panel"
                        >
                          {calendarVisible ? "Mbyll" : "Hap"}
                        </Button>
                        <Button
                          icon={<ReloadOutlined aria-hidden="true" />}
                          onClick={generateRegularReservations}
                          aria-label="Rifresko rezervimet e rregullta"
                        >
                          {isMobile ? "" : "Rifresko"}
                        </Button>
                      </Space>
                    }
                  >
                    <div
                      id="calendar-panel"
                      style={{
                        maxHeight: calendarVisible ? 800 : 0,
                        overflow: "hidden",
                        transition: "max-height 0.35s ease",
                      }}
                      aria-hidden={!calendarVisible}
                    >
                      <div
                        style={{
                          overflowX: "auto",
                          overflowY: "hidden",
                          width: "100%",
                        }}
                      >
                        <div
                          style={{
                            display: "inline-block",
                            minWidth: isMobile ? 600 : 700,
                          }}
                        >
                          <Calendar
                            cellRender={dateCellRender}
                            onSelect={(date) => {
                              setSelectedDate(date);
                              setCalendarVisible(false);
                            }}
                            headerRender={calendarHeader}
                            style={{ background: "white", borderRadius: 8 }}
                          />
                        </div>
                      </div>
                    </div>
                  </Card>

                  <Card
                    title={
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: isMobile ? 8 : 12,
                          flexWrap: "wrap",
                        }}
                      >
                        <Button
                          shape="circle"
                          icon={<LeftOutlined aria-hidden="true" />}
                          onClick={goToPrevDay}
                          aria-label="Dita e mëparshme"
                          disabled={selectedDate.isSame(minDate, "day")}
                          size={btnSize}
                        />
                        <span
                          style={{
                            fontSize: isMobile ? 14 : 16,
                            fontWeight: 600,
                            minWidth: isMobile ? 160 : 220,
                            textAlign: "center",
                          }}
                          aria-live="polite"
                          aria-atomic="true"
                        >
                          {selectedDateLabel}
                        </span>
                        <Button
                          shape="circle"
                          icon={<RightOutlined aria-hidden="true" />}
                          onClick={goToNextDay}
                          aria-label="Dita e ardhshme"
                          disabled={selectedDate.isSame(maxDate, "day")}
                          size={btnSize}
                        />
                      </div>
                    }
                    extra={
                      <Button
                        type="primary"
                        icon={<PlusOutlined aria-hidden="true" />}
                        style={gradientBtn}
                        aria-label="Shto rezervim të ri"
                        onClick={() => {
                          setEditingReservation(null);
                          reservationForm.setFieldsValue({
                            date: selectedDate,
                            time: dayjs("00:00", "HH:mm"),
                          });
                          setIsReservationModalVisible(true);
                        }}
                        size={btnSize}
                      >
                        {isMobile ? "" : "Rezervim i Ri"}
                      </Button>
                    }
                  >
                    <HourSlotView
                      date={selectedDate}
                      reservations={reservations}
                      onAddAtTime={openAddAtTime}
                      onEdit={handleEditReservation}
                      onDelete={handleDeleteReservation}
                      isMobile={isMobile}
                    />
                  </Card>
                </div>
              ),
            },
            {
              key: "reservations",
              label: (
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <ClockCircleOutlined aria-hidden="true" />
                  <span>Të Gjitha Rezervimet</span>
                </span>
              ),
              children: (
                <Card
                  title="Të Gjitha Rezervimet"
                  extra={
                    <Button
                      type="primary"
                      icon={<PlusOutlined aria-hidden="true" />}
                      style={gradientBtn}
                      aria-label="Shto rezervim të ri"
                      onClick={() => {
                        setEditingReservation(null);
                        reservationForm.resetFields();
                        setIsReservationModalVisible(true);
                      }}
                    >
                      <span style={{ marginLeft: 4 }}>Rezervim i Ri</span>
                    </Button>
                  }
                >
                  <Table
                    columns={reservationColumns}
                    dataSource={futureReservations}
                    rowKey="id"
                    pagination={{ pageSize: 20 }}
                    scroll={{ x: "max-content" }}
                    aria-label="Lista e rezervimeve"
                  />
                </Card>
              ),
            },
            {
              key: "regular",
              label: (
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <ReloadOutlined aria-hidden="true" />
                  <span>Rezervime të Rregullta</span>
                </span>
              ),
              children: (
                <Card
                  title="Rezervime të Rregullta"
                  extra={
                    <Button
                      type="primary"
                      icon={<PlusOutlined aria-hidden="true" />}
                      style={gradientBtn}
                      aria-label="Shto rezervim të rregullt të ri"
                      onClick={() => {
                        setEditingRegular(null);
                        regularForm.resetFields();
                        setIsRegularModalVisible(true);
                      }}
                    >
                      <span style={{ marginLeft: 4 }}>
                        Rezervim i Rregullt i Ri
                      </span>
                    </Button>
                  }
                >
                  <div
                    role="note"
                    style={{
                      marginBottom: 16,
                      padding: 12,
                      background: "#f0f5ff",
                      borderRadius: 8,
                    }}
                  >
                    <Text type="secondary">
                      ℹ️ Rezervimet e rregullta gjenerohen automatikisht çdo
                      muaj.
                    </Text>
                  </div>
                  <Table
                    columns={regularColumns}
                    dataSource={regularReservations}
                    rowKey="id"
                    pagination={false}
                    scroll={{ x: "max-content" }}
                    aria-label="Lista e rezervimeve të rregullta"
                  />
                </Card>
              ),
            },
          ]}
        />
      </Content>

      <Modal
        title={editingReservation ? "Ndrysho Rezervimin" : "Rezervim i Ri"}
        open={isReservationModalVisible}
        onCancel={closeReservationModal}
        footer={null}
        width={modalWidth}
        style={modalStyle}
        destroyOnClose
      >
        <Form
          form={reservationForm}
          layout="vertical"
          onFinish={handleReservationSubmit}
          initialValues={{
            date: selectedDate,
            time: dayjs("00:00", "HH:mm"),
            price: 1000,
          }}
        >
          <Form.Item
            label="Data"
            name="date"
            rules={[{ required: true, message: "Zgjidhni datën!" }]}
          >
            <DatePicker
              style={{ width: "100%" }}
              format="DD.MM.YYYY"
              disabledDate={disabledDate}
              aria-label="Zgjidhni datën"
            />
          </Form.Item>
          <Space style={{ marginBottom: 16 }}>
            <Button
              shape="circle"
              icon={<LeftOutlined aria-hidden="true" />}
              aria-label="Dita e mëparshme"
              onClick={() => {
                const current =
                  reservationForm.getFieldValue("date") || dayjs();
                const prev = current.subtract(1, "day");
                if (!prev.isBefore(minDate))
                  reservationForm.setFieldValue("date", prev);
              }}
            />
            <Button
              shape="circle"
              icon={<RightOutlined aria-hidden="true" />}
              aria-label="Dita e ardhshme"
              onClick={() => {
                const current =
                  reservationForm.getFieldValue("date") || dayjs();
                const next = current.add(1, "day");
                if (!next.isAfter(maxDate))
                  reservationForm.setFieldValue("date", next);
              }}
            />
          </Space>
          <Form.Item
            label="Ora"
            name="time"
            rules={[
              { required: true, message: "Zgjidhni orën!" },
              { validator: validateStadiumHour },
            ]}
          >
            <TimePicker
              style={{ width: "100%" }}
              format="HH:mm"
              minuteStep={TIME_MINUTE_STEP}
              disabledTime={() => DISABLED_TIME_CONFIG}
              aria-label="Zgjidhni orën"
            />
          </Form.Item>
          <CommonFields />
          <Form.Item>
            <ModalActions
              onCancel={closeReservationModal}
              isEditing={!!editingReservation}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={
          editingRegular
            ? "Ndrysho Rezervimin e Rregullt"
            : "Rezervim i Rregullt i Ri"
        }
        open={isRegularModalVisible}
        onCancel={closeRegularModal}
        footer={null}
        width={modalWidth}
        style={modalStyle}
        destroyOnClose
      >
        <Form
          form={regularForm}
          layout="vertical"
          onFinish={handleRegularSubmit}
          initialValues={{
            dayOfWeek: 1,
            time: dayjs("00:00", "HH:mm"),
            price: 1000,
            isActive: true,
          }}
        >
          <Form.Item
            label="Dita e javës"
            name="dayOfWeek"
            rules={[{ required: true, message: "Zgjidhni ditën!" }]}
          >
            <Select aria-label="Zgjidhni ditën e javës">
              {Object.entries(DAY_NAMES).map(([v, label]) => (
                <Option key={v} value={parseInt(v)}>
                  {label}
                </Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item
            label="Ora"
            name="time"
            rules={[
              { required: true, message: "Zgjidhni orën!" },
              { validator: validateStadiumHour },
            ]}
          >
            <TimePicker
              style={{ width: "100%" }}
              format="HH:mm"
              minuteStep={TIME_MINUTE_STEP}
              disabledTime={() => DISABLED_TIME_CONFIG}
              aria-label="Zgjidhni orën"
            />
          </Form.Item>
          <CommonFields />
          <Form.Item label="Aktiv" name="isActive" valuePropName="checked">
            <Switch aria-label="Rezervimi aktiv" />
          </Form.Item>
          <Form.Item>
            <ModalActions
              onCancel={closeRegularModal}
              isEditing={!!editingRegular}
            />
          </Form.Item>
        </Form>
      </Modal>

      <Footer
        role="contentinfo"
        style={{
          textAlign: "center",
          background: HEADER_GRADIENT,
          padding: "12px 0",
          fontSize: 12,
          color: "white",
        }}
      >
        Stadium Demo — Designed & Built by <strong>Musa Sulejmani</strong>
      </Footer>
    </Layout>
  );
};

export default StadiumAdmin;
