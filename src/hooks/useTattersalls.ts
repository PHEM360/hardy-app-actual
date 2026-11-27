import { useEffect, useState, useCallback } from "react";
import {
  doc,
  onSnapshot,
  setDoc,
  collection,
  addDoc,
  updateDoc,
  arrayUnion,
  deleteDoc,
  query,
  orderBy,
  onSnapshot as onColSnapshot,
  serverTimestamp,
} from "firebase/firestore";
import {
  ref,
  uploadBytes,
  getDownloadURL,
} from "firebase/storage";
import { db, storage } from "@/lib/firebase";

export interface BalanceRecord {
  date: string;
  month: string;
  balance: number;
}

export interface Expense {
  date: string;
  desc: string;
  type: string;
  frequency: string;
  amount: number;
}

export interface TatDocument {
  id: string;
  name: string;
  date: string;
  url: string;
  fileType: string;
  notes?: string;
  linkedNoteId?: string;
  linkedNoteType?: "note" | "task";
  linkedNoteText?: string;
}

export interface TatComment {
  id: string;
  text: string;
  authorName: string;
  createdAt?: any;
}

export interface TatNote {
  id: string;
  text: string;
  author?: string;
  authorId?: string;
  done: boolean;
  createdAt?: any;
  type?: 'task' | 'note';
  dueDate?: string;
  comments?: TatComment[];
}

export const DEFAULT_EXPENSE_CATEGORIES = [
  "Insurance",
  "Council Tax",
  "Gas & Electricity",
  "Water",
  "Ground Rent",
  "Maintenance",
  "Mortgage",
  "Other",
];

// Single shared Firestore doc for balance + expenses
const SHARED_DOC = doc(db, "tattersalls", "shared");

export function useTattersalls() {
  const [balanceHistory, setBalanceHistory] = useState<BalanceRecord[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<string[]>(DEFAULT_EXPENSE_CATEGORIES);
  const [documents, setDocuments] = useState<TatDocument[]>([]);
  const [notes, setNotes] = useState<TatNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Subscribe to shared doc (balance + expenses)
  useEffect(() => {
    const unsub = onSnapshot(SHARED_DOC, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setBalanceHistory(data.balanceHistory ?? []);
        setExpenses(data.expenses ?? []);
        setExpenseCategories(data.expenseCategories ?? DEFAULT_EXPENSE_CATEGORIES);
      } else {
        setBalanceHistory([]);
        setExpenses([]);
      }
      setLoading(false);
    }, () => setLoading(false));
    return () => unsub();
  }, []);

  // Subscribe to documents subcollection
  useEffect(() => {
    const q = query(
      collection(db, "tattersalls", "shared", "documents"),
      orderBy("createdAt", "desc")
    );
    const unsub = onColSnapshot(q, (snap) => {
      setDocuments(
        snap.docs.map((d) => ({
          id: d.id,
          name: d.data().name ?? "",
          date: d.data().date ?? "",
          url: d.data().url ?? "",
          fileType: d.data().fileType ?? "file",
          notes: d.data().notes ?? "",
          linkedNoteId: d.data().linkedNoteId ?? undefined,
          linkedNoteType: d.data().linkedNoteType ?? undefined,
          linkedNoteText: d.data().linkedNoteText ?? undefined,
        }))
      );
    });
    return () => unsub();
  }, []);

  // Subscribe to notes/tasks subcollection
  useEffect(() => {
    const q = query(
      collection(db, "tattersalls", "shared", "notes"),
      orderBy("createdAt", "desc")
    );
    const unsub = onColSnapshot(q, (snap) => {
      setNotes(
        snap.docs.map((d) => ({
          id: d.id,
          text: d.data().text ?? "",
          author: d.data().author ?? "",
          authorId: d.data().authorId ?? undefined,
          done: d.data().done ?? false,
          createdAt: d.data().createdAt,
          type: d.data().type ?? 'task',
          dueDate: d.data().dueDate ?? undefined,
          comments: d.data().comments ?? [],
        }))
      );
    });
    return () => unsub();
  }, []);

  const addBalance = useCallback(async (record: BalanceRecord) => {
    const existing = await new Promise<BalanceRecord[]>((resolve) => {
      const unsub = onSnapshot(SHARED_DOC, (snap) => {
        unsub();
        resolve(snap.exists() ? (snap.data().balanceHistory ?? []) : []);
      }, () => {});
    });
    await setDoc(SHARED_DOC, { balanceHistory: [...existing, record] }, { merge: true });
  }, []);

  const addExpense = useCallback(async (expense: Expense) => {
    const existing = await new Promise<Expense[]>((resolve) => {
      const unsub = onSnapshot(SHARED_DOC, (snap) => {
        unsub();
        resolve(snap.exists() ? (snap.data().expenses ?? []) : []);
      }, () => {});
    });
    await setDoc(SHARED_DOC, { expenses: [...existing, expense] }, { merge: true });
  }, []);

  const saveExpenseCategories = useCallback(async (cats: string[]) => {
    await setDoc(SHARED_DOC, { expenseCategories: cats }, { merge: true });
  }, []);

  const uploadDocument = useCallback(async (
    file: File,
    link?: { noteId: string; type: "note" | "task"; text: string },
  ) => {
    setUploadingDoc(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      const fileType = file.type.startsWith("image/") ? "image" : ext === "pdf" ? "pdf" : "file";
      const storageRef = ref(storage, `tattersalls/${Date.now()}_${file.name}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      await addDoc(collection(db, "tattersalls", "shared", "documents"), {
        name: file.name,
        date: new Date().toISOString().split("T")[0],
        url,
        fileType,
        notes: "",
        createdAt: serverTimestamp(),
        ...(link ? {
          linkedNoteId: link.noteId,
          linkedNoteType: link.type,
          linkedNoteText: link.text,
        } : {}),
      });
    } finally {
      setUploadingDoc(false);
    }
  }, []);

  const updateDocument = useCallback(async (id: string, data: Partial<Pick<TatDocument, "name" | "notes">>) => {
    await updateDoc(doc(db, "tattersalls", "shared", "documents", id), data as Record<string, unknown>);
  }, []);

  const addNote = useCallback(async (
    text: string,
    author?: string,
    type?: 'task' | 'note',
    dueDate?: string,
    authorId?: string,
  ) => {
    const noteRef = await addDoc(collection(db, "tattersalls", "shared", "notes"), {
      text,
      author: author ?? "",
      authorId: authorId ?? "",
      done: false,
      createdAt: serverTimestamp(),
      type: type ?? 'task',
      comments: [],
      ...(dueDate ? { dueDate } : {}),
    });
    return noteRef.id;
  }, []);

  const updateNote = useCallback(async (id: string, text: string) => {
    await updateDoc(doc(db, "tattersalls", "shared", "notes", id), { text });
  }, []);

  const addComment = useCallback(async (noteId: string, text: string, authorName: string) => {
    const comment: TatComment = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text,
      authorName,
      createdAt: new Date().toISOString(),
    };
    await updateDoc(doc(db, "tattersalls", "shared", "notes", noteId), {
      comments: arrayUnion(comment),
    });
  }, []);

  const toggleNote = useCallback(async (id: string, done: boolean) => {
    await updateDoc(doc(db, "tattersalls", "shared", "notes", id), { done });
  }, []);

  const deleteNote = useCallback(async (id: string) => {
    await deleteDoc(doc(db, "tattersalls", "shared", "notes", id));
  }, []);

  return {
    balanceHistory,
    expenses,
    expenseCategories,
    documents,
    notes,
    loading,
    uploadingDoc,
    addBalance,
    addExpense,
    saveExpenseCategories,
    uploadDocument,
    updateDocument,
    addNote,
    updateNote,
    addComment,
    toggleNote,
    deleteNote,
  };
}
