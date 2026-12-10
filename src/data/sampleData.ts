import { ProjectState } from '../types';

export const UNIVERSITY_SAMPLE_PROJECT: ProjectState = {
  title: "Department of Information and Communication Engineering (ICE) - Autumn 2026",
  days: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday"],
  slots: [
    { id: "slot-1", label: "08:20 - 09:50", group: "morning" },
    { id: "slot-2", label: "09:50 - 11:20", group: "morning" },
    { id: "slot-3", label: "11:20 - 12:50", group: "morning" },
    { id: "slot-4", label: "01:10 - 02:40", group: "afternoon" },
    { id: "slot-5", label: "02:40 - 04:10", group: "afternoon" },
  ],
  rooms: [
    { id: "rm-402", name: "Room 402", type: "Theory", capacity: 70 },
    { id: "rm-403", name: "Room 403", type: "Theory", capacity: 70 },
    { id: "rm-404", name: "Room 404", type: "Theory", capacity: 70 },
    { id: "rm-407", name: "Room 407", type: "Theory", capacity: 70 },

    { id: "lab-302", name: "Lab 302", type: "Lab", capacity: 40 },
    { id: "lab-303", name: "Lab 303", type: "Lab", capacity: 40 },
    { id: "lab-304", name: "Lab 304", type: "Lab", capacity: 40 },
    { id: "lab-305", name: "Lab 305", type: "Lab", capacity: 40 }
  ],
  batches: [
    {
      id: "batch-l1t1",
      name: "L1T1",
      department: "ICE",
      studentCount: 65
    },
    {
      id: "batch-l1t2",
      name: "L1T2",
      department: "ICE",
      studentCount: 65
    },
    {
      id: "batch-l1t3",
      name: "L1T3",
      department: "ICE",
      studentCount: 65
    },
    {
      id: "batch-l2t2",
      name: "L2T2",
      department: "ICE",
      studentCount: 60
    },
    {
      id: "batch-l2t3",
      name: "L2T3",
      department: "ICE",
      studentCount: 60
    },
    {
      id: "batch-l3t2",
      name: "L3T2",
      department: "ICE",
      studentCount: 55
    },
    {
      id: "batch-l3t3",
      name: "L3T3",
      department: "ICE",
      studentCount: 55
    },
    {
      id: "batch-l4t2",
      name: "L4T2",
      department: "ICE",
      studentCount: 50
    },
    {
      id: "batch-l4t3",
      name: "L4T3",
      department: "ICE",
      studentCount: 50
    }
  ],
  teachers: [
    {
      id: "t-akp",
      name: "AKP",
      initial: "AKP",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-db",
      name: "DB",
      initial: "DB",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-dbh",
      name: "DBh",
      initial: "DBh",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-fh",
      name: "FH",
      initial: "FH",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-gjf",
      name: "GJF",
      initial: "GJF",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-ijm",
      name: "IJM",
      initial: "IJM",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-mah",
      name: "MAH",
      initial: "MAH",
      priority: 1,
      email: "",
      prefs: []
    },
    {
      id: "t-mb",
      name: "MB",
      initial: "MB",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-mmr",
      name: "MMR",
      initial: "MMR",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-sam",
      name: "SAM",
      initial: "SAM",
      priority: 1,
      email: "",
      prefs: []
    },
    {
      id: "t-shs",
      name: "SHS",
      initial: "SHS",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-ta",
      name: "TA",
      initial: "TA",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-tno",
      name: "TNO",
      initial: "TNO",
      priority: 1,
      email: "",
      prefs: []
    },
    {
      id: "t-trs",
      name: "TRS",
      initial: "TRS",
      priority: 2,
      email: "",
      prefs: []
    },
    {
      id: "t-zi",
      name: "ZI",
      initial: "ZI",
      priority: 2,
      email: "",
      prefs: []
    }
  ],
  courses: [
    {
      id: "crs-1141",
      code: "ICE 1141",
      title: "ICE 1141",
      teacherId: "t-gjf",
      roomId: "rm-402",
      batchId: "batch-l1t1",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-1143",
      code: "ICE 1143",
      title: "ICE 1143",
      teacherId: "t-ta",
      roomId: "rm-402",
      batchId: "batch-l1t1",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-1144",
      code: "ICE 1144",
      title: "ICE 1144",
      teacherId: "t-sam",
      roomId: "lab-304",
      batchId: "batch-l1t1",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-1347",
      code: "ICE 1347",
      title: "ICE 1347",
      teacherId: "t-sam",
      roomId: "rm-404",
      batchId: "batch-l1t3",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-1348",
      code: "ICE 1348",
      title: "ICE 1348",
      teacherId: "t-sam",
      roomId: "lab-302",
      batchId: "batch-l1t3",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-2241",
      code: "ICE 2241",
      title: "ICE 2241",
      teacherId: "t-gjf",
      roomId: "rm-402",
      batchId: "batch-l2t2",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-2242",
      code: "ICE 2242",
      title: "ICE 2242",
      teacherId: "t-gjf",
      roomId: "lab-302",
      batchId: "batch-l2t2",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-2243",
      code: "ICE 2243",
      title: "ICE 2243",
      teacherId: "t-akp",
      roomId: "rm-404",
      batchId: "batch-l2t2",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-2244",
      code: "ICE 2244",
      title: "ICE 2244",
      teacherId: "t-akp",
      roomId: "lab-305",
      batchId: "batch-l2t2",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-2247",
      code: "ICE 2247",
      title: "ICE 2247",
      teacherId: "t-mah",
      roomId: "rm-404",
      batchId: "batch-l2t2",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-2248",
      code: "ICE 2248",
      title: "ICE 2248",
      teacherId: "t-mah",
      roomId: "lab-302",
      batchId: "batch-l2t2",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-2341",
      code: "ICE 2341",
      title: "ICE 2341",
      teacherId: "t-zi",
      roomId: "rm-403",
      batchId: "batch-l2t3",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-3140",
      code: "ICE 3140",
      title: "ICE 3140",
      teacherId: "t-tno",
      roomId: "rm-407",
      batchId: "batch-l2t3",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-3141",
      code: "ICE 3141",
      title: "ICE 3141",
      teacherId: "t-shs",
      roomId: "rm-404",
      batchId: "batch-l2t3",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-3143",
      code: "ICE 3143",
      title: "ICE 3143",
      teacherId: "t-db",
      roomId: "lab-305",
      batchId: "batch-l3t2",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-3144",
      code: "ICE 3144",
      title: "ICE 3144",
      teacherId: "t-db",
      roomId: "lab-302",
      batchId: "batch-l3t2",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-3145",
      code: "ICE 3145",
      title: "ICE 3145",
      teacherId: "t-ta",
      roomId: "rm-403",
      batchId: "batch-l2t3",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-3146",
      code: "ICE 3146",
      title: "ICE 3146",
      teacherId: "t-sam",
      roomId: "lab-303",
      batchId: "batch-l2t3",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-3241",
      code: "ICE 3241",
      title: "ICE 3241",
      teacherId: "t-fh",
      roomId: "rm-402",
      batchId: "batch-l3t2",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-3242",
      code: "ICE 3242",
      title: "ICE 3242",
      teacherId: "t-gjf",
      roomId: "lab-302",
      batchId: "batch-l3t2",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-3243",
      code: "ICE 3243",
      title: "ICE 3243",
      teacherId: "t-shs",
      roomId: "lab-302",
      batchId: "batch-l3t2",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-3244",
      code: "ICE 3244",
      title: "ICE 3244",
      teacherId: "t-shs",
      roomId: "lab-304",
      batchId: "batch-l3t2",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-3341",
      code: "ICE 3341",
      title: "ICE 3341",
      teacherId: "t-fh",
      roomId: "rm-403",
      batchId: "batch-l3t3",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-3342",
      code: "ICE 3342",
      title: "ICE 3342",
      teacherId: "t-tno",
      roomId: "lab-304",
      batchId: "batch-l3t3",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-3345",
      code: "ICE 3345",
      title: "ICE 3345",
      teacherId: "t-shs",
      roomId: "rm-407",
      batchId: "batch-l3t3",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-3347",
      code: "ICE 3347",
      title: "ICE 3347",
      teacherId: "t-tno",
      roomId: "rm-407",
      batchId: "batch-l3t3",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-3447",
      code: "ICE 3447",
      title: "ICE 3447",
      teacherId: "t-db",
      roomId: "rm-403",
      batchId: "batch-l4t2",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-415",
      code: "ICE 415",
      title: "ICE 415",
      teacherId: "t-tno",
      roomId: "rm-407",
      batchId: "batch-l4t2",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-416",
      code: "ICE 416",
      title: "ICE 416",
      teacherId: "t-tno",
      roomId: "lab-303",
      batchId: "batch-l4t3",
      type: "lab",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-435",
      code: "ICE 435",
      title: "ICE 435",
      teacherId: "t-mah",
      roomId: "rm-402",
      batchId: "batch-l4t3",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-443",
      code: "ICE 443",
      title: "ICE 443",
      teacherId: "t-fh",
      roomId: "rm-402",
      batchId: "batch-l4t2",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-447",
      code: "ICE 447",
      title: "ICE 447",
      teacherId: "t-db",
      roomId: "rm-403",
      batchId: "batch-l4t2",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-449",
      code: "ICE 449",
      title: "ICE 449",
      teacherId: "t-zi",
      roomId: "rm-403",
      batchId: "batch-l4t2",
      type: "theory",
      sessionsPerWeek: 2,
      durationSlots: 1
    },
    {
      id: "crs-496",
      code: "ICE 496",
      title: "Industrial Training I",
      teacherId: "t-tno",
      roomId: "rm-407",
      batchId: "batch-l4t2",
      type: "project",
      sessionsPerWeek: 1,
      durationSlots: 2
    },
    {
      id: "crs-499",
      code: "ICE 499",
      title: "Capstone Project",
      teacherId: "t-zi",
      roomId: "rm-402",
      batchId: "batch-l4t3",
      type: "project",
      sessionsPerWeek: 1,
      durationSlots: 2
    }
  ],
  routine: [],
  unscheduled: []
};

export const HIGHSCHOOL_SAMPLE_PROJECT: ProjectState = {
  title: "Springfield Academy High School Timetable",
  days: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
  slots: [
    { id: "hs-1", label: "08:30 - 09:15", group: "morning" },
    { id: "hs-2", label: "09:20 - 10:05", group: "morning" },
    { id: "hs-3", label: "10:10 - 10:55", group: "morning" },
    { id: "hs-4", label: "11:15 - 12:00", group: "morning" },
    { id: "hs-5", label: "12:45 - 01:30", group: "afternoon" },
    { id: "hs-6", label: "01:35 - 02:20", group: "afternoon" }
  ],
  rooms: [
    { id: "hs-r101", name: "Room 101 (Grade 9)", type: "Theory", capacity: 35 },
    { id: "hs-r102", name: "Room 102 (Grade 10)", type: "Theory", capacity: 35 },
    { id: "hs-r103", name: "Room 103 (Grade 11)", type: "Theory", capacity: 35 },
    { id: "hs-sci", name: "Science Physics Lab", type: "Lab", capacity: 30 }
  ],
  batches: [
    { id: "hs-g9", name: "Grade 9-A", studentCount: 32 },
    { id: "hs-g10", name: "Grade 10-A", studentCount: 30 },
    { id: "hs-g11", name: "Grade 11 Science", studentCount: 28 }
  ],
  teachers: [
    { id: "hs-t1", name: "Mr. Robert Vance", initial: "RV", priority: 1, prefs: [{ day: "Monday", slotIndex: 0 }] },
    { id: "hs-t2", name: "Ms. Clara Bennett", initial: "CB", priority: 1, prefs: [{ day: "Tuesday", slotIndex: 0 }] },
    { id: "hs-t3", name: "Dr. Arthur Pendelton", initial: "AP", priority: 2, prefs: [{ day: "Wednesday", slotIndex: 1 }] }
  ],
  courses: [
    { id: "hs-c1", code: "ENG 9", title: "English Literature", teacherId: "hs-t1", roomId: "hs-r101", batchId: "hs-g9", type: "theory", sessionsPerWeek: 2, durationSlots: 1 },
    { id: "hs-c2", code: "PHY 11", title: "Physics Lab & Theory", teacherId: "hs-t3", roomId: "hs-sci", batchId: "hs-g11", type: "lab", sessionsPerWeek: 1, durationSlots: 2 },
    { id: "hs-c3", code: "MTH 10", title: "Algebra & Geometry", teacherId: "hs-t2", roomId: "hs-r102", batchId: "hs-g10", type: "theory", sessionsPerWeek: 2, durationSlots: 1 }
  ],
  routine: [],
  unscheduled: []
};
