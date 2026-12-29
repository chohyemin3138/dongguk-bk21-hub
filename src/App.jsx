import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getFirestore,
  collection,
  getDocs,
  onSnapshot,
  addDoc,
  deleteDoc,
  doc,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import {
  FileText,
  MessageSquare,
  Sparkles,
  Plus,
  Search,
  Download,
  Trash2,
  Calendar,
  Bell,
  Link2,
  Check,
  X,
  ChevronDown,
  ChevronUp,
  Send,
  BookOpen,
  AlertCircle,
  Loader2,
  Edit3,
  Clock,
  Tag,
  User,
  Upload,
} from 'lucide-react';

// ==========================================
// 0. 웹 배포 시 아래 값만 입력하면 즉시 작동합니다.
//    (비워두면 미리보기 환경 변수를 자동 사용합니다)
// ==========================================
const DEPLOY_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCW_W9Y1DuSadEezLCXRb3-7pHrdsRm_r0',
  authDomain: 'dongguk-bk21-hub.firebaseapp.com',
  projectId: 'dongguk-bk21-hub',
  storageBucket: 'dongguk-bk21-hub.firebasestorage.app',
  messagingSenderId: '1061702566234',
  appId: '1:1061702566234:web:bebe0182be963ec247b363',
};
const DEPLOY_GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || '';
  (typeof process !== 'undefined' && process.env?.VITE_GEMINI_API_KEY) || '';

// ==========================================
// 1. Firebase Initialization (with safe fallback)
// ==========================================
let parsedFirebaseConfig = null;
try {
  if (DEPLOY_FIREBASE_CONFIG.apiKey) {
    parsedFirebaseConfig = DEPLOY_FIREBASE_CONFIG;
  } else if (typeof __firebase_config !== 'undefined' && __firebase_config) {
    parsedFirebaseConfig = JSON.parse(__firebase_config);
  }
} catch (err) {
  console.warn('Invalid Firebase config, falling back to local mode.', err);
}

const isFirebaseConfigured = Boolean(
  parsedFirebaseConfig && parsedFirebaseConfig.apiKey
);

let app = null;
let auth = null;
let db = null;

if (isFirebaseConfigured) {
  app = initializeApp(parsedFirebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

const appId = typeof __app_id !== 'undefined' ? __app_id : 'bk21-hub-default';

const LOCAL_KEYS = {
  resources: `${appId}_resources`,
  qas: `${appId}_qas`,
  ddays: `${appId}_ddays`,
  notice: `${appId}_notice`,
  aiMessages: `${appId}_ai_messages_private`,
};

const readLocal = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const writeLocal = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error('LocalStorage write error:', err);
  }
};

// ==========================================
// 2. Constants & Initial Seed Data
// ==========================================
const SEED_RESOURCES = [
  {
    id: 'seed-res-1',
    title: '5단계 BK21사업 기본계획(안) 주요 변경사항 안내',
    source: '교육부',
    date: '2026-12-15',
    author: '대학원실',
    fileName: '5단계_BK21_기본계획안_요약.txt',
    fileType: 'text/plain',
    content: `[p.3 / Ⅰ. 추진 배경 및 방향]
5단계 BK21사업은 연구중심대학 체제 강화와 신진연구인력 및 석·박사급 인재의 안정적 연구환경 조성을 목표로 한다.

[p.8 / Ⅱ. 참여교수 자격 기준]
교육연구단(팀)에 참여하는 전임교원은 신청 마감일 기준 본교 재직 중이며, 정년 잔여기간이 사업 기간의 1/2 이상인 자를 원칙으로 한다. 단, 정년 잔여기간이 1/2 미만이라도 교내 규정상 대체 인력 확약 시 일부 예외를 인정한다.

[p.14 / Ⅲ. 대학원생 연구장학금 지원]
참여 대학원생 지원 기준은 석사과정 월 100만 원 이상, 박사과정 월 160만 원 이상, 박사수료생(연구생 등록자) 월 130만 원 이상으로 상향 조정될 예정이다.`,
    note: '교육부 공청회 배포 자료 기준(가상 예시)',
    isSeed: true,
  },
  {
    id: 'seed-res-2',
    title: '동국대학교 BK21 사업비 집행 및 관리 지침',
    source: '교내규정',
    date: '2026-12-20',
    author: '산학협력단/대학원실',
    fileName: '동국대_BK21_사업비_집행지침.txt',
    fileType: 'text/plain',
    content: `[제5조 / 연구비 집행 마감]
당해 연도 회계 마감을 위한 모든 연구비 및 일반수용비 집행 건은 2027년 1월 30일 17:00까지 전자결재 상신 및 증빙 제출이 완료되어야 한다.

[제12조 / 해외학술대회 참가 지원]
참여 대학원생이 주저자(제1저자 또는 교신저자)로 논문을 발표하는 국제학술대회에 한하여 등록비, 항공료 및 체재비를 지원한다. 온라인 참가의 경우 등록비만 실비 지원한다.`,
    note: '교내 내부 규정 요약본(가상 예시)',
    isSeed: true,
  },
];

const SEED_QAS = [
  {
    id: 'seed-qa-1',
    title: '박사수료생의 연구장학금 지원 가능 여부 및 최소 기준',
    question:
      '박사과정 수료 후 연구생 등록을 완료한 학생도 5단계 BK21 연구장학금을 받을 수 있나요?',
    answer:
      '네, 가능합니다. 5단계 BK21사업 기본계획(안) p.14에 따르면 박사수료생(연구생 등록자)에 한하여 월 130만 원 이상을 기준으로 지원하도록 명시되어 있습니다. 단, 주 40시간 이상 교육·연구에 전념해야 하며 4대 보험 직장가입자는 제외됩니다.',
    sourceType: 'BK21 홈페이지',
    sourceDetail: '',
    answerDate: '2026-12-22',
    author: '대학원실',
    isSeed: true,
  },
  {
    id: 'seed-qa-2',
    title: '온라인 국제학술대회 참가 시 체재비 지원 가능 여부',
    question:
      '참여 대학원생이 해외 국제학술대회에 온라인(화상)으로 발표할 경우 체재비나 항공료 정산이 가능한가요?',
    answer:
      '불가합니다. 교내 BK21 사업비 집행 지침 제12조에 따라 온라인 참가의 경우에는 학술대회 등록비만 실비 지원되며, 항공료 및 체재비는 지원되지 않습니다.',
    sourceType: '개별 유선 문의',
    sourceDetail: '',
    answerDate: '2026-12-26',
    author: 'AI융합교육연구단 TF',
    isSeed: true,
  },
];

const SEED_DDAYS = [
  {
    id: 'seed-dday-1',
    title: '신청 현황 조사서 제출 마감',
    date: '2027-01-13',
  },
  {
    id: 'seed-dday-2',
    title: '연구비 집행 마감',
    date: '2027-01-30',
  },
];

const RESOURCE_SOURCES = ['교육부', '교내규정', '기타'];
const QA_SOURCES = [
  'BK21 홈페이지',
  '개별 유선 문의',
  '개별 이메일 문의',
  '기타(직접입력)',
];

// ==========================================
// 3. Helper Functions
// ==========================================
const calculateDDay = (targetDateStr) => {
  if (!targetDateStr) return '';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(targetDateStr);
  target.setHours(0, 0, 0, 0);
  const diffTime = target - today;
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'D-Day';
  return diffDays > 0 ? `D-${diffDays}` : `D+${Math.abs(diffDays)}`;
};

const getSourceBadgeClass = (source) => {
  switch (source) {
    case '교육부':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200';
    case '교내규정':
      return 'bg-slate-800 text-white border-slate-700';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
};

const getQASourceBadgeClass = (sourceType) => {
  switch (sourceType) {
    case 'BK21 홈페이지':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case '개별 유선 문의':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case '개별 이메일 문의':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
};

const fetchWithBackoff = async (url, options, maxRetries = 3) => {
  let delay = 1000;
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await fetch(url, options);
      if (response.ok) return response;
      if (response.status === 429 || response.status >= 500) {
        await new Promise((r) => setTimeout(r, delay));
        delay *= 2;
      } else {
        return response;
      }
    } catch (err) {
      if (i === maxRetries - 1) throw err;
      await new Promise((r) => setTimeout(r, delay));
      delay *= 2;
    }
  }
  throw new Error('요청이 여러 번 실패했습니다. 잠시 후 다시 시도해주세요.');
};

// ==========================================
// 4. Main App Component
// ==========================================
export default function App() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState('ai');

  const [resources, setResources] = useState([]);
  const [qas, setQas] = useState([]);
  const [ddays, setDdays] = useState([]);
  const [notice, setNotice] = useState(
    '5단계 BK21사업 준비팀(TF) 및 대학원실 공용 업무 허브입니다. 모든 자료와 Q&A는 실시간으로 공유됩니다.'
  );

  const [toast, setToast] = useState(null);
  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const [isEditingNotice, setIsEditingNotice] = useState(false);
  const [noticeInput, setNoticeInput] = useState('');

  const [showDDayModal, setShowDDayModal] = useState(false);
  const [newDDay, setNewDDay] = useState({ title: '', date: '' });

  const [resSearch, setResSearch] = useState('');
  const [resFilter, setResFilter] = useState('전체');
  const [showResModal, setShowResModal] = useState(false);
  const [resForm, setResForm] = useState({
    title: '',
    source: '교육부',
    date: new Date().toISOString().split('T')[0],
    author: '',
    fileName: '',
    fileType: '',
    fileUrl: '',
    content: '',
    note: '',
  });
  const [selectedFile, setSelectedFile] = useState(null);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [qaSearch, setQaSearch] = useState('');
  const [qaSourceFilter, setQaSourceFilter] = useState('전체');
  const [showQaModal, setShowQaModal] = useState(false);
  const [qaForm, setQaForm] = useState({
    title: '',
    question: '',
    answer: '',
    sourceType: 'BK21 홈페이지',
    sourceDetail: '',
    answerDate: new Date().toISOString().split('T')[0],
    author: '',
  });
  const [expandedQaId, setExpandedQaId] = useState(null);

  const WELCOME_MESSAGE = {
    role: 'assistant',
    text: '안녕하세요! 등록된 자료실 파일과 Q&A 아카이브만을 근거로 답변하는 5단계 BK21 AI 검색 도우미입니다. 이 대화 내용은 현재 접속한 사용자 본인에게만 표시되며 다른 이용자와 공유되지 않습니다.',
    isWelcome: true,
  };
  const [messages, setMessages] = useState([WELCOME_MESSAGE]);
  const [chatInput, setChatInput] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);
  const chatEndRef = useRef(null);

  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setResources(readLocal(LOCAL_KEYS.resources, []));
      setQas(readLocal(LOCAL_KEYS.qas, []));
      setDdays(readLocal(LOCAL_KEYS.ddays, []));
      const savedNotice = readLocal(LOCAL_KEYS.notice, null);
      if (savedNotice) setNotice(savedNotice);
      const savedMsgs = readLocal(LOCAL_KEYS.aiMessages, null);
      if (savedMsgs && savedMsgs.length > 0) setMessages(savedMsgs);
      setUser({ uid: 'local-user' });
      return;
    }

    const initAuth = async () => {
      try {
        if (
          typeof __initial_auth_token !== 'undefined' &&
          __initial_auth_token
        ) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        if (
          err?.code === 'auth/configuration-not-found' ||
          err?.code === 'auth/operation-not-allowed'
        ) {
          let fallbackUid = readLocal(`${appId}_fallback_uid`, null);
          if (!fallbackUid) {
            fallbackUid = `anon-${Date.now()}-${Math.random()
              .toString(36)
              .slice(2, 8)}`;
            writeLocal(`${appId}_fallback_uid`, fallbackUid);
          }
          setUser({ uid: fallbackUid });
        } else {
          console.error('Auth error:', err);
        }
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || !isFirebaseConfigured || !db) return;

    const resRef = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'resources'
    );
    const unsubRes = onSnapshot(
      resRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setResources(list);
      },
      (err) => console.error('Resources snapshot error:', err)
    );

    const qaRef = collection(db, 'artifacts', appId, 'public', 'data', 'qas');
    const unsubQa = onSnapshot(
      qaRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) =>
          (b.answerDate || '').localeCompare(a.answerDate || '')
        );
        setQas(list);
      },
      (err) => console.error('QAs snapshot error:', err)
    );

    const ddayRef = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'ddays'
    );
    const unsubDDay = onSnapshot(
      ddayRef,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
        setDdays(list);
      },
      (err) => console.error('DDays snapshot error:', err)
    );

    const noticeRef = doc(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'settings',
      'notice'
    );
    const unsubNotice = onSnapshot(
      noticeRef,
      (docSnap) => {
        if (docSnap.exists() && docSnap.data().text) {
          setNotice(docSnap.data().text);
        }
      },
      (err) => console.error('Notice snapshot error:', err)
    );

    const privateChatRef = collection(
      db,
      'artifacts',
      appId,
      'users',
      user.uid,
      'ai_messages'
    );
    const unsubPrivateChat = onSnapshot(
      privateChatRef,
      (snapshot) => {
        if (snapshot.empty) {
          setMessages([WELCOME_MESSAGE]);
          return;
        }
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
        setMessages([WELCOME_MESSAGE, ...list]);
      },
      (err) => console.error('Private chat snapshot error:', err)
    );

    return () => {
      unsubRes();
      unsubQa();
      unsubDDay();
      unsubNotice();
      unsubPrivateChat();
    };
  }, [user]);

  useEffect(() => {
    if (activeTab === 'ai') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeTab]);

  const displayResources =
    resources.length > 0 ? resources : SEED_RESOURCES;
  const displayQas = qas.length > 0 ? qas : SEED_QAS;
  const displayDdays = ddays.length > 0 ? ddays : SEED_DDAYS;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast('현재 페이지 링크가 복사되었습니다. 팀원들과 공유하세요!');
    } catch {
      const input = document.createElement('input');
      input.value = window.location.href;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      showToast('현재 페이지 링크가 복사되었습니다.');
    }
  };

  const handleSaveNotice = async () => {
    if (!user || !noticeInput.trim()) return;
    const text = noticeInput.trim();
    if (!isFirebaseConfigured || !db) {
      setNotice(text);
      writeLocal(LOCAL_KEYS.notice, text);
      setIsEditingNotice(false);
      showToast('공지 배너가 로컬에 업데이트되었습니다.');
      return;
    }
    try {
      await setDoc(
        doc(db, 'artifacts', appId, 'public', 'data', 'settings', 'notice'),
        {
          text,
          updatedAt: serverTimestamp(),
        }
      );
      setIsEditingNotice(false);
      showToast('공지 배너가 업데이트되었습니다.');
    } catch (err) {
      console.error(err);
      showToast('공지 저장 중 오류가 발생했습니다.', 'error');
    }
  };

  const handleAddDDay = async (e) => {
    e.preventDefault();
    if (!user || !newDDay.title.trim() || !newDDay.date) return;
    const item = {
      title: newDDay.title.trim(),
      date: newDDay.date,
    };
    if (!isFirebaseConfigured || !db) {
      const updated = [
        ...ddays,
        { id: `local-dday-${Date.now()}`, ...item },
      ].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      setDdays(updated);
      writeLocal(LOCAL_KEYS.ddays, updated);
      setNewDDay({ title: '', date: '' });
      setShowDDayModal(false);
      showToast('핵심 일정이 로컬에 추가되었습니다.');
      return;
    }
    try {
      await addDoc(
        collection(db, 'artifacts', appId, 'public', 'data', 'ddays'),
        {
          ...item,
          createdAt: serverTimestamp(),
        }
      );
      setNewDDay({ title: '', date: '' });
      setShowDDayModal(false);
      showToast('핵심 일정이 추가되었습니다.');
    } catch (err) {
      console.error(err);
      showToast('일정 추가 중 오류가 발생했습니다.', 'error');
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    const ext = file.name.split('.').pop()?.toLowerCase();
    const isTextReadable = ['txt', 'md', 'csv', 'json', 'log'].includes(ext);

    if (isTextReadable) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const text = String(ev.target?.result || '').slice(0, 15000);
        setResForm((prev) => ({
          ...prev,
          fileName: file.name,
          fileType: file.type || 'text/plain',
          content: prev.content ? `${prev.content}\n\n${text}` : text,
        }));
        showToast('원본 파일이 첨부되었으며 텍스트가 자동 추출되었습니다.');
      };
      reader.readAsText(file);
    } else {
      setResForm((prev) => ({
        ...prev,
        fileName: file.name,
        fileType: file.type || 'application/octet-stream',
      }));
      showToast('원본 파일이 첨부되었습니다. 등록 시 원본 그대로 업로드됩니다.');
    }
  };

  const handleSaveResource = async (e) => {
    e.preventDefault();
    if (!user || !resForm.title.trim()) {
      showToast('자료명을 입력해 주세요.', 'error');
      return;
    }
    if (!resForm.fileName) {
      showToast('파일첨부를 해주세요.', 'error');
      return;
    }

    setIsUploadingFile(true);

    try {
      let dataUrl = '';
      if (selectedFile) {
        dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(selectedFile);
        });
      }

      const newItem = {
        title: resForm.title.trim(),
        source: resForm.source,
        date: resForm.date,
        author: resForm.author.trim() || '대학원실/미기재',
        fileName: resForm.fileName,
        fileType: resForm.fileType || 'application/octet-stream',
        fileUrl: !isFirebaseConfigured || !db ? dataUrl : '',
        content: resForm.content.trim(),
        note: resForm.note.trim(),
      };

      if (!isFirebaseConfigured || !db) {
        const updated = [
          { id: `local-res-${Date.now()}`, ...newItem },
          ...resources,
        ].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        setResources(updated);
        writeLocal(LOCAL_KEYS.resources, updated);
        setResForm({
          title: '',
          source: '교육부',
          date: new Date().toISOString().split('T')[0],
          author: '',
          fileName: '',
          fileType: '',
          fileUrl: '',
          content: '',
          note: '',
        });
        setSelectedFile(null);
        setShowResModal(false);
        showToast('원본 파일이 로컬 자료실에 등록되었습니다.');
        return;
      }

      // 무료 Firestore 용량 제한(1MB)을 피하기 위해 원본 파일을 700KB 단위로 분할 저장
      const CHUNK_SIZE = 700000;
      const chunkCount = dataUrl ? Math.ceil(dataUrl.length / CHUNK_SIZE) : 0;

      const docRef = await addDoc(
        collection(db, 'artifacts', appId, 'public', 'data', 'resources'),
        {
          ...newItem,
          hasChunks: chunkCount > 0,
          chunkCount,
          createdAt: serverTimestamp(),
        }
      );

      if (chunkCount > 0) {
        const chunksCol = collection(
          db,
          'artifacts',
          appId,
          'public',
          'data',
          'resources',
          docRef.id,
          'fileChunks'
        );
        for (let i = 0; i < chunkCount; i++) {
          await setDoc(doc(chunksCol, String(i).padStart(5, '0')), {
            index: i,
            data: dataUrl.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE),
          });
        }
      }

      setResForm({
        title: '',
        source: '교육부',
        date: new Date().toISOString().split('T')[0],
        author: '',
        fileName: '',
        fileType: '',
        fileUrl: '',
        content: '',
        note: '',
      });
      setSelectedFile(null);
      setShowResModal(false);
      showToast('원본 파일이 공유 자료실에 등록되었습니다.');
    } catch (err) {
      console.error('File upload/save error:', err);
      showToast('파일 업로드 중 오류가 발생했습니다.', 'error');
    } finally {
      setIsUploadingFile(false);
    }
  };

  const handleDownloadResource = async (res) => {
    // 1. 무료 Firestore 분할 저장된 원본 파일 복원 및 다운로드
    if (res.hasChunks && isFirebaseConfigured && db) {
      try {
        showToast('원본 파일을 준비 중입니다...');
        const chunksSnap = await getDocs(
          collection(
            db,
            'artifacts',
            appId,
            'public',
            'data',
            'resources',
            res.id,
            'fileChunks'
          )
        );
        if (!chunksSnap.empty) {
          const sorted = chunksSnap.docs
            .map((d) => d.data())
            .sort((a, b) => a.index - b.index);
          const fullDataUrl = sorted.map((c) => c.data).join('');
          const a = document.createElement('a');
          a.href = fullDataUrl;
          a.download = res.fileName || `${res.title}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          showToast('원본 파일을 다운로드했습니다.');
          return;
        }
      } catch (err) {
        console.error('Chunk download error:', err);
        showToast('원본 파일 다운로드 중 오류가 발생했습니다.', 'error');
        return;
      }
    }

    // 2. 기존 fileUrl(로컬 Data URL 등)이 있으면 원본 그대로 다운로드
    if (res.fileUrl) {
      try {
        const a = document.createElement('a');
        a.href = res.fileUrl;
        a.download = res.fileName || `${res.title}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast('원본 파일을 다운로드했습니다.');
        return;
      } catch (err) {
        console.warn('Direct download error:', err);
      }
    }

    // 3. 원본 파일이 저장되지 않은 기존 자료 안내
    showToast(
      '이 자료는 원본 파일이 저장되기 전에 등록된 항목입니다. 삭제 후 PDF·HWP·워드·엑셀 파일을 다시 업로드해 주세요.',
      'error'
    );
  };

  // ------------------------------------------
  // Handlers: Q&A
  // ------------------------------------------
  const handleSaveQa = async (e) => {
    e.preventDefault();
    if (!user || !qaForm.title.trim() || !qaForm.answer.trim()) {
      showToast('질의 내용과 답변 내용을 입력해 주세요.', 'error');
      return;
    }
    const newItem = {
      title: qaForm.title.trim(),
      question: qaForm.question.trim(),
      answer: qaForm.answer.trim(),
      sourceType: qaForm.sourceType,
      sourceDetail:
        qaForm.sourceType === '기타(직접입력)'
          ? qaForm.sourceDetail.trim()
          : '',
      answerDate: qaForm.answerDate,
      author: qaForm.author.trim() || '대학원실/미기재',
    };
    if (!isFirebaseConfigured || !db) {
      const updated = [
        { id: `local-qa-${Date.now()}`, ...newItem },
        ...qas,
      ].sort((a, b) =>
        (b.answerDate || '').localeCompare(a.answerDate || '')
      );
      setQas(updated);
      writeLocal(LOCAL_KEYS.qas, updated);
      setQaForm({
        title: '',
        question: '',
        answer: '',
        sourceType: 'BK21 홈페이지',
        sourceDetail: '',
        answerDate: new Date().toISOString().split('T')[0],
        author: '',
      });
      setShowQaModal(false);
      showToast('질의응답이 로컬 아카이브에 등록되었습니다.');
      return;
    }
    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'qas'), {
        ...newItem,
        createdAt: serverTimestamp(),
      });
      setQaForm({
        title: '',
        question: '',
        answer: '',
        sourceType: 'BK21 홈페이지',
        sourceDetail: '',
        answerDate: new Date().toISOString().split('T')[0],
        author: '',
      });
      setShowQaModal(false);
      showToast('질의응답이 아카이브에 등록되었습니다.');
    } catch (err) {
      console.error(err);
      showToast('Q&A 등록 중 오류가 발생했습니다.', 'error');
    }
  };

  // ------------------------------------------
  // Handlers: Delete Confirmation
  // ------------------------------------------
  const confirmDelete = async () => {
    if (!deleteTarget || !user) return;
    if (deleteTarget.isSeed) {
      showToast('샘플 데이터는 새 데이터를 등록하면 자동으로 대체됩니다.', 'error');
      setDeleteTarget(null);
      return;
    }
    if (!isFirebaseConfigured || !db) {
      if (deleteTarget.type === 'resource') {
        const updated = resources.filter((r) => r.id !== deleteTarget.id);
        setResources(updated);
        writeLocal(LOCAL_KEYS.resources, updated);
      } else if (deleteTarget.type === 'qa') {
        const updated = qas.filter((q) => q.id !== deleteTarget.id);
        setQas(updated);
        writeLocal(LOCAL_KEYS.qas, updated);
      } else {
        const updated = ddays.filter((d) => d.id !== deleteTarget.id);
        setDdays(updated);
        writeLocal(LOCAL_KEYS.ddays, updated);
      }
      showToast('삭제되었습니다.');
      setDeleteTarget(null);
      return;
    }
    try {
      const colName =
        deleteTarget.type === 'resource'
          ? 'resources'
          : deleteTarget.type === 'qa'
          ? 'qas'
          : 'ddays';
      await deleteDoc(
        doc(db, 'artifacts', appId, 'public', 'data', colName, deleteTarget.id)
      );
      showToast('삭제되었습니다.');
    } catch (err) {
      console.error(err);
      showToast('삭제 중 오류가 발생했습니다.', 'error');
    } finally {
      setDeleteTarget(null);
    }
  };

  // ------------------------------------------
  // Handler: AI Grounded Search (Gemini API)
  // ------------------------------------------
  const savePrivateMessage = async (msg) => {
    const payload = { ...msg, createdAtMs: Date.now() };
    if (!isFirebaseConfigured || !db || !user) {
      setMessages((prev) => {
        const next = [...prev, payload];
        writeLocal(
          LOCAL_KEYS.aiMessages,
          next.filter((m) => !m.isWelcome)
        );
        return next;
      });
      return;
    }
    try {
      await addDoc(
        collection(db, 'artifacts', appId, 'users', user.uid, 'ai_messages'),
        payload
      );
    } catch (err) {
      console.error('Private message save error:', err);
      setMessages((prev) => [...prev, payload]);
    }
  };

  const handleClearMyChat = async () => {
    if (!isFirebaseConfigured || !db || !user) {
      setMessages([WELCOME_MESSAGE]);
      writeLocal(LOCAL_KEYS.aiMessages, []);
      showToast('내 AI 대화 기록이 초기화되었습니다.');
      return;
    }
    try {
      const myMsgs = messages.filter((m) => m.id);
      await Promise.all(
        myMsgs.map((m) =>
          deleteDoc(
            doc(db, 'artifacts', appId, 'users', user.uid, 'ai_messages', m.id)
          )
        )
      );
      showToast('내 AI 대화 기록이 초기화되었습니다.');
    } catch (err) {
      console.error(err);
      showToast('대화 초기화 중 오류가 발생했습니다.', 'error');
    }
  };

  const handleSendMessage = async (presetQuery = null) => {
    const query = (presetQuery ?? chatInput).trim();
    if (!query || isAiLoading) return;

    setChatInput('');
    setIsAiLoading(true);
    await savePrivateMessage({ role: 'user', text: query });

    const resourcesContext = displayResources
      .map(
        (r, i) =>
          `[자료 ${i + 1}] 자료명: ${r.title} | 출처: ${r.source} | 파일명: ${
            r.fileName
          } | 등록일: ${r.date}\n내용:\n${r.content || '(본문 텍스트 없음)'}`
      )
      .join('\n\n');

    const qasContext = displayQas
      .map(
        (q, i) =>
          `[Q&A ${i + 1}] 제목: ${q.title} | 출처: ${q.sourceType}${
            q.sourceDetail ? `(${q.sourceDetail})` : ''
          } | 답변일: ${q.answerDate}\n질의: ${q.question || '-'}\n답변: ${
            q.answer
          }`
      )
      .join('\n\n');

    const systemPrompt = `당신은 '5단계 BK21 사업 준비 업무 허브'의 근거 기반 AI 검색 도우미입니다.
반드시 아래 규칙을 엄격하게 준수하세요:
1. 현재 제공된 [자료실 문서]와 [Q&A 아카이브]에 있는 내용에만 근거하여 답변하세요.
2. 자료에 근거가 없거나 답변을 확실할 수 없는 경우 절대 추측하거나 일반 상식으로 보완하지 말고 반드시 "등록된 자료에서 확인되지 않습니다."라고만 안내하세요.
3. 답변을 할 때는 본문 답변 아래에 반드시 "[근거 출처]"라는 표제를 붙이고, 근거가 된 파일명(또는 Q&A 제목 및 출처), 페이지/항목명, 해당 원문 발췌 내용을 함께 제시하세요.`;

    const userPrompt = `=== [자료실 문서] ===
${resourcesContext || '등록된 자료 없음'}

=== [Q&A 아카이브] ===
${qasContext || '등록된 Q&A 없음'}

=== [사용자 질문] ===
${query}`;

    try {
      const apiKey = DEPLOY_GEMINI_API_KEY || '';
      if (!apiKey) {
        await savePrivateMessage({
          role: 'assistant',
          text: 'Gemini API 키가 설정되지 않았습니다. Vercel 환경변수(VITE_GEMINI_API_KEY)를 확인해 주세요.',
          isError: true,
        });
        return;
      }

      // 자료 공유실에 업로드된 원본 파일(PDF 등)을 직접 읽어 AI에 전달
      const contentParts = [{ text: userPrompt }];
      const supportedMimePrefixes = [
        'application/pdf',
        'image/',
        'text/',
      ];

      for (const res of displayResources) {
        if (res.isSeed) continue;
        const mimeType = (res.fileType || '').toLowerCase();
        const isPdf =
          mimeType === 'application/pdf' ||
          (res.fileName || '').toLowerCase().endsWith('.pdf');
        const isSupported =
          isPdf || supportedMimePrefixes.some((p) => mimeType.startsWith(p));
        if (!isSupported) continue;

        let dataUrl = res.fileUrl || '';
        if (!dataUrl && res.hasChunks && isFirebaseConfigured && db) {
          try {
            const chunksSnap = await getDocs(
              collection(
                db,
                'artifacts',
                appId,
                'public',
                'data',
                'resources',
                res.id,
                'fileChunks'
              )
            );
            if (!chunksSnap.empty) {
              const sorted = chunksSnap.docs
                .map((d) => d.data())
                .sort((a, b) => a.index - b.index);
              dataUrl = sorted.map((c) => c.data).join('');
            }
          } catch (err) {
            console.warn('AI file chunk load failed:', res.fileName, err);
          }
        }

        if (dataUrl && dataUrl.includes(',')) {
          const base64Data = dataUrl.split(',')[1];
          // 너무 큰 요청 방지 (약 15MB 이하 base64만 첨부)
          if (base64Data && base64Data.length < 20000000) {
            contentParts.push({
              text: `\n[첨부 원본 파일: ${res.title} (${res.fileName})]`,
            });
            contentParts.push({
              inlineData: {
                mimeType: isPdf ? 'application/pdf' : res.fileType,
                data: base64Data,
              },
            });
          }
        }
      }

      const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;
      const response = await fetchWithBackoff(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: contentParts }],
          systemInstruction: { parts: [{ text: systemPrompt }] },
        }),
      });

      const result = await response.json();
      const text =
        result?.candidates?.[0]?.content?.parts?.[0]?.text ||
        '등록된 자료에서 확인되지 않습니다.';

      await savePrivateMessage({ role: 'assistant', text });
    } catch (err) {
      console.error('Gemini API error:', err);
      await savePrivateMessage({
        role: 'assistant',
        text: 'AI 응답을 불러오는 중 일시적인 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
        isError: true,
      });
    } finally {
      setIsAiLoading(false);
    }
  };

  // Filtered Lists
  const filteredResources = displayResources.filter((r) => {
    const matchSource = resFilter === '전체' || r.source === resFilter;
    const matchSearch =
      !resSearch.trim() ||
      r.title?.toLowerCase().includes(resSearch.toLowerCase()) ||
      r.content?.toLowerCase().includes(resSearch.toLowerCase()) ||
      r.author?.toLowerCase().includes(resSearch.toLowerCase());
    return matchSource && matchSearch;
  });

  const filteredQas = displayQas.filter((q) => {
    const matchSource =
      qaSourceFilter === '전체' || q.sourceType === qaSourceFilter;
    const matchSearch =
      !qaSearch.trim() ||
      q.title?.toLowerCase().includes(qaSearch.toLowerCase()) ||
      q.question?.toLowerCase().includes(qaSearch.toLowerCase()) ||
      q.answer?.toLowerCase().includes(qaSearch.toLowerCase());
    return matchSource && matchSearch;
  });

  // Helper to highlight [근거 출처] box in AI answers
  const renderAiMessage = (text) => {
    const marker = '[근거 출처]';
    if (text.includes(marker)) {
      const [mainPart, citationPart] = text.split(marker);
      return (
        <div className="space-y-3">
          <div className="whitespace-pre-wrap leading-relaxed text-slate-800">
            {mainPart.trim()}
          </div>
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 text-sm text-indigo-950">
            <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-indigo-800">
              <BookOpen className="h-4 w-4" />
              근거 출처 및 원문 확인
            </div>
            <div className="whitespace-pre-wrap leading-relaxed text-slate-700">
              {citationPart.trim()}
            </div>
          </div>
        </div>
      );
    }
    const isNotFound = text.includes('등록된 자료에서 확인되지 않습니다');
    return (
      <div
        className={`whitespace-pre-wrap leading-relaxed ${
          isNotFound ? 'font-medium text-amber-800' : 'text-slate-800'
        }`}
      >
        {isNotFound && (
          <AlertCircle className="mr-1.5 inline h-4 w-4 text-amber-600" />
        )}
        {text}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-lg transition-all">
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 text-amber-400" />
          ) : (
            <Check className="h-4 w-4 text-emerald-400" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-900 text-white shadow-sm">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                5단계 BK21 사업 준비 업무 허브
              </h1>
              <p className="text-xs text-slate-500">
                동국대학교 대학원실 · 13개 준비팀(TF) 공동 협업 포털
              </p>
            </div>
          </div>

          <button
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-800 transition hover:bg-indigo-100"
          >
            <Link2 className="h-4 w-4" />
            <span className="hidden sm:inline">링크 공유</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <section className="rounded-2xl border border-indigo-100 bg-indigo-900 p-4 text-white shadow-sm sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 rounded-lg bg-white/15 p-1.5">
                <Bell className="h-4 w-4 text-indigo-100" />
              </span>
              {isEditingNotice ? (
                <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-start">
                  <textarea
                    rows={3}
                    value={noticeInput}
                    onChange={(e) => setNoticeInput(e.target.value)}
                    className="w-full min-w-[260px] resize-y rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-sm leading-relaxed text-white placeholder-indigo-200 focus:outline-none focus:ring-2 focus:ring-white/40 sm:w-[460px]"
                    placeholder="최신 지침 변경/공지 내용을 입력하세요 (Enter로 줄바꿈)"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleSaveNotice}
                      className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-50"
                    >
                      저장
                    </button>
                    <button
                      onClick={() => setIsEditingNotice(false)}
                      className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/25"
                    >
                      취소
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <span className="mb-0.5 block text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                    최신 지침 변경 · 공지
                  </span>
                  <p className="whitespace-pre-wrap text-sm font-medium leading-relaxed text-white">
                    {notice}
                  </p>
                </div>
              )}
            </div>
            {!isEditingNotice && (
              <button
                onClick={() => {
                  setNoticeInput(notice);
                  setIsEditingNotice(true);
                }}
                className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-indigo-100 transition hover:bg-white/20 sm:self-center"
              >
                <Edit3 className="h-3.5 w-3.5" />
                수정
              </button>
            )}
          </div>
        </section>

        <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
          <a
            href="#section-ai"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-800"
          >
            <Sparkles className="h-4 w-4" />
            1. 근거기반 AI검색 도우미
          </a>
          <a
            href="#section-info"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <FileText className="h-4 w-4" />
            2. 정보 공유실
          </a>
          <a
            href="#section-dday"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            <Calendar className="h-4 w-4" />
            3. 핵심일정 D-Day
          </a>
        </nav>

        <section
          id="section-ai"
          className="flex h-[380px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm scroll-mt-20"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-700 text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  1. 근거기반 AI검색 도우미
                </h2>
                <p className="text-xs text-slate-500">
                  현재 자료 {displayResources.length}건 · Q&A {displayQas.length}건을 실시간 참조합니다.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                개인별 대화 분리 보호
              </span>
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-800">
                출처 없는 추측 금지 모드
              </span>
              <button
                onClick={handleClearMyChat}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100"
                title="현재 접속자의 대화 기록만 삭제"
              >
                내 대화 비우기
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.map((msg, idx) => (
              <div
                key={msg.id || idx}
                className={`flex ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-sm ${
                    msg.role === 'user'
                      ? 'bg-indigo-700 text-white'
                      : msg.isError
                      ? 'border border-red-200 bg-red-50 text-red-800'
                      : 'border border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  {msg.role === 'user'
                    ? msg.text
                    : renderAiMessage(msg.text)}
                </div>
              </div>
            ))}
            {isAiLoading && (
              <div className="flex justify-start">
                <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  등록된 자료와 Q&A에서 근거를 찾는 중...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            className="border-t border-slate-200 bg-slate-50 px-4 py-3"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="등록된 자료와 Q&A를 바탕으로 질문하세요 (예: 박사수료생 연구장학금 기준은?)"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                disabled={isAiLoading}
              />
              <button
                type="submit"
                disabled={isAiLoading || !chatInput.trim()}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-700 text-white transition hover:bg-indigo-800 disabled:bg-slate-300"
                title="질문 전송"
              >
                <Send className="h-4 w-4" />
              </button>
            </div>
          </form>
        </section>

        <section id="section-info" className="space-y-6 scroll-mt-20 pt-2">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
            <FileText className="h-5 w-5 text-indigo-700" />
            <h2 className="text-lg font-bold text-slate-900">2. 정보 공유실</h2>
          </div>

          <div id="section-resources" className="space-y-4 scroll-mt-20">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-700" />
              <h3 className="text-base font-bold text-slate-900">
                1) 자료 공유실
              </h3>
            </div>

            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={resSearch}
                    onChange={(e) => setResSearch(e.target.value)}
                    placeholder="자료명, 작성자 검색..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['전체', ...RESOURCE_SOURCES].map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setResFilter(src)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        resFilter === src
                          ? 'bg-indigo-700 text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {src}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowResModal(true)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-800"
              >
                <Plus className="h-4 w-4" />
                새 자료 등록
              </button>
            </div>

            {resources.length === 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                현재는 초기 <strong>예시 샘플 자료</strong>가 표시되고 있습니다. 우측 상단의 <strong>[새 자료 등록]</strong> 버튼으로 실제 파일을 올려보세요.
              </div>
            )}

            <div className="space-y-3">
              {filteredResources.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                  검색 조건에 맞는 자료가 없습니다.
                </div>
              ) : (
                filteredResources.map((res) => (
                  <div
                    key={res.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${getSourceBadgeClass(
                              res.source
                            )}`}
                          >
                            {res.source}
                          </span>
                          {res.isSeed && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                              샘플
                            </span>
                          )}
                        </div>
                        <h4 className="text-base font-bold text-slate-900">
                          {res.title}
                        </h4>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span className="flex items-center gap-1">
                            <FileText className="h-3.5 w-3.5" />
                            {res.fileName}
                          </span>
                          <span className="flex items-center gap-1">
                            <Calendar className="h-3.5 w-3.5" />
                            {res.date}
                          </span>
                          <span className="flex items-center gap-1">
                            <User className="h-3.5 w-3.5" />
                            {res.author}
                          </span>
                        </div>
                        {res.note && (
                          <p className="text-xs text-slate-400">
                            비고: {res.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownloadResource(res)}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          다운로드
                        </button>
                        {!res.isSeed && (
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                type: 'resource',
                                id: res.id,
                                title: res.title,
                              })
                            }
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            title="자료 삭제"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div id="section-qa" className="space-y-4 scroll-mt-20 pt-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-indigo-700" />
              <h3 className="text-base font-bold text-slate-900">
                2) Q&A 정보
              </h3>
            </div>
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-1 flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={qaSearch}
                    onChange={(e) => setQaSearch(e.target.value)}
                    placeholder="질의 내용, 답변 검색..."
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <select
                  value={qaSourceFilter}
                  onChange={(e) => setQaSourceFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="전체">전체 출처</option>
                  {QA_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={() => setShowQaModal(true)}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-800"
              >
                <Plus className="h-4 w-4" />
                Q&A 등록
              </button>
            </div>

            {qas.length === 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800">
                현재는 초기 <strong>예시 샘플 Q&A</strong>가 표시되고 있습니다. 우측 상단의 <strong>[Q&A 등록]</strong> 버튼으로 실제 질의응답을 추가해 보세요.
              </div>
            )}

            <div className="space-y-3">
              {filteredQas.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
                  검색 조건에 맞는 Q&A가 없습니다.
                </div>
              ) : (
                filteredQas.map((qa) => {
                  const isExpanded = expandedQaId === qa.id;
                  return (
                    <div
                      key={qa.id}
                      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200"
                    >
                      <div
                        className="flex cursor-pointer flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                        onClick={() =>
                          setExpandedQaId(isExpanded ? null : qa.id)
                        }
                      >
                        <div className="flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${getQASourceBadgeClass(
                                qa.sourceType
                              )}`}
                            >
                              {qa.sourceType}
                              {qa.sourceDetail ? ` (${qa.sourceDetail})` : ''}
                            </span>
                            {qa.isSeed && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                샘플
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-slate-900">
                            {qa.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              답변일: {qa.answerDate}
                            </span>
                            <span className="flex items-center gap-1">
                              <User className="h-3.5 w-3.5" />
                              등록: {qa.author}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600">
                            {isExpanded ? (
                              <>
                                접기 <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                답변 보기 <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </span>
                          {!qa.isSeed && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget({
                                  type: 'qa',
                                  id: qa.id,
                                  title: qa.title,
                                });
                              }}
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                              title="Q&A 삭제"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-4 space-y-3 border-t border-slate-100 pt-3 text-sm">
                          <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3">
                            <span className="mb-1 block text-xs font-bold text-indigo-700">
                              A. 답변 내용
                            </span>
                            <p className="whitespace-pre-wrap leading-relaxed text-slate-800">
                              {qa.answer}
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        <section id="section-dday" className="space-y-4 scroll-mt-20 pt-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-indigo-700" />
                <h2 className="text-base font-bold text-slate-900">
                  3. 핵심일정 D-Day
                </h2>
              </div>
              <button
                onClick={() => setShowDDayModal(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-200"
              >
                <Plus className="h-3.5 w-3.5" />
                일정 추가
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {displayDdays.map((item) => (
                <div
                  key={item.id}
                  className="group flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-indigo-200 hover:bg-indigo-50/40"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800">
                      {item.title}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5" />
                      {item.date}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-indigo-900 px-2.5 py-1 text-xs font-bold text-white">
                      {calculateDDay(item.date)}
                    </span>
                    {!item.isSeed && (
                      <button
                        onClick={() =>
                          setDeleteTarget({
                            type: 'dday',
                            id: item.id,
                            title: item.title,
                          })
                        }
                        className="rounded p-1 text-slate-400 opacity-0 transition hover:bg-red-50 hover:text-red-600 group-hover:opacity-100"
                        title="일정 삭제"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <a
              href="#section-resources"
              className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50 p-4 text-left transition hover:border-indigo-200 hover:bg-indigo-50/40"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  등록된 자료
                </span>
                <FileText className="h-4 w-4 text-indigo-700" />
              </div>
              <div className="mt-3">
                <span className="text-2xl font-bold text-slate-900">
                  {displayResources.length}
                </span>
                <span className="ml-1 text-xs text-slate-500">건</span>
              </div>
            </a>

            <a
              href="#section-qa"
              className="flex flex-col justify-between rounded-xl border border-slate-100 bg-slate-50 p-4 text-left transition hover:border-indigo-200 hover:bg-indigo-50/40"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  누적 Q&A
                </span>
                <MessageSquare className="h-4 w-4 text-indigo-700" />
              </div>
              <div className="mt-3">
                <span className="text-2xl font-bold text-slate-900">
                  {displayQas.length}
                </span>
                <span className="ml-1 text-xs text-slate-500">건</span>
              </div>
            </a>
          </div>
        </section>
      </main>

      {showDDayModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">핵심 일정 추가</h3>
              <button
                onClick={() => setShowDDayModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddDDay} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  일정명
                </label>
                <input
                  type="text"
                  required
                  value={newDDay.title}
                  onChange={(e) =>
                    setNewDDay({ ...newDDay, title: e.target.value })
                  }
                  placeholder="예: 자체평가 보고서 초안 제출"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  마감일
                </label>
                <input
                  type="date"
                  required
                  value={newDDay.date}
                  onChange={(e) =>
                    setNewDDay({ ...newDDay, date: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDDayModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
                >
                  추가
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showResModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">새 자료 등록</h3>
              <button
                onClick={() => setShowResModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveResource} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    자료명 *
                  </label>
                  <input
                    type="text"
                    required
                    value={resForm.title}
                    onChange={(e) =>
                      setResForm({ ...resForm, title: e.target.value })
                    }
                    placeholder="예: 5단계 BK21 기본계획 안내"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    말머리(출처 구분) *
                  </label>
                  <select
                    value={resForm.source}
                    onChange={(e) =>
                      setResForm({ ...resForm, source: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    {RESOURCE_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    등록일
                  </label>
                  <input
                    type="date"
                    value={resForm.date}
                    onChange={(e) =>
                      setResForm({ ...resForm, date: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    작성자 / 사업단
                  </label>
                  <input
                    type="text"
                    value={resForm.author}
                    onChange={(e) =>
                      setResForm({ ...resForm, author: e.target.value })
                    }
                    placeholder="예: 대학원실 / AI융합준비팀"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  파일 첨부 (TXT/MD/CSV는 본문 자동 추출)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-600 transition hover:border-indigo-400 hover:bg-indigo-50/40">
                  <Upload className="h-4 w-4 text-indigo-600" />
                  <span>
                    {resForm.fileName
                      ? `첨부됨: ${resForm.fileName}`
                      : '클릭하여 파일 선택 (PDF, HWP, TXT, CSV 등)'}
                  </span>
                  <input
                    type="file"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  본문 / 핵심 내용 (AI 검색용 텍스트)
                </label>
                <textarea
                  rows={4}
                  value={resForm.content}
                  onChange={(e) =>
                    setResForm({ ...resForm, content: e.target.value })
                  }
                  placeholder="PDF/HWP 파일은 텍스트가 자동 추출되지 않으므로, AI가 답변에 참고할 핵심 조항이나 내용을 이곳에 붙여넣어 주세요."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  비고
                </label>
                <input
                  type="text"
                  value={resForm.note}
                  onChange={(e) =>
                    setResForm({ ...resForm, note: e.target.value })
                  }
                  placeholder="간단한 참고 사항"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowResModal(false);
                    setSelectedFile(null);
                  }}
                  disabled={isUploadingFile}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isUploadingFile}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:bg-indigo-400"
                >
                  {isUploadingFile && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {isUploadingFile ? '업로드 중...' : '자료 등록'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showQaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                질의응답(Q&A) 등록
              </h3>
              <button
                onClick={() => setShowQaModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveQa} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    답변 날짜 *
                  </label>
                  <input
                    type="date"
                    required
                    value={qaForm.answerDate}
                    onChange={(e) =>
                      setQaForm({ ...qaForm, answerDate: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    출처 구분 *
                  </label>
                  <select
                    value={qaForm.sourceType}
                    onChange={(e) =>
                      setQaForm({ ...qaForm, sourceType: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  >
                    {QA_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    등록자 / 사업단
                  </label>
                  <input
                    type="text"
                    value={qaForm.author}
                    onChange={(e) =>
                      setQaForm({ ...qaForm, author: e.target.value })
                    }
                    placeholder="예: 대학원실"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {qaForm.sourceType === '기타(직접입력)' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    출처 상세 입력
                  </label>
                  <input
                    type="text"
                    value={qaForm.sourceDetail}
                    onChange={(e) =>
                      setQaForm({ ...qaForm, sourceDetail: e.target.value })
                    }
                    placeholder="예: 교육부 설명회 현장 질의"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  질의 내용 *
                </label>
                <input
                  type="text"
                  required
                  value={qaForm.title}
                  onChange={(e) =>
                    setQaForm({ ...qaForm, title: e.target.value })
                  }
                  placeholder="예: 박사수료생 연구장학금 지원 가능 여부"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  답변 내용 *
                </label>
                <textarea
                  rows={4}
                  required
                  value={qaForm.answer}
                  onChange={(e) =>
                    setQaForm({ ...qaForm, answer: e.target.value })
                  }
                  placeholder="확인된 공식 답변 내용을 입력해 주세요."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQaModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800"
                >
                  Q&A 등록
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">삭제 확인</h3>
            <p className="mt-2 text-sm text-slate-600">
              <strong className="text-slate-900">{deleteTarget.title}</strong>
              <br />
              항목을 정말 삭제하시겠습니까? 삭제된 데이터는 복구할 수 없습니다.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                취소
              </button>
              <button
                onClick={confirmDelete}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                삭제
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
