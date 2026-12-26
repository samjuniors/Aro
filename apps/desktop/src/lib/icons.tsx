import {
  type Icon,
  type IconProps,
  AppWindow as PhAppWindow,
  Archive as PhArchive,
  ArrowClockwise as PhArrowClockwise,
  ArrowElbowDownLeft as PhArrowElbowDownLeft,
  ArrowLineDown as PhArrowLineDown,
  ArrowLineUp as PhArrowLineUp,
  ArrowsOut as PhArrowsOut,
  ArrowSquareOut as PhArrowSquareOut,
  ArrowUp as PhArrowUp,
  ArrowUpRight as PhArrowUpRight,
  At as PhAt,
  Bell as PhBell,
  Book as PhBook,
  BookmarkSimple as PhBookmarkSimple,
  Books as PhBooks,
  BoxArrowUp as PhBoxArrowUp,
  Brain as PhBrain,
  Browser as PhBrowser,
  Bug as PhBug,
  CaretDown as PhCaretDown,
  CaretLeft as PhCaretLeft,
  CaretRight as PhCaretRight,
  CaretUp as PhCaretUp,
  ChartBar as PhChartBar,
  ChatCenteredDots as PhChatCenteredDots,
  ChatCenteredText as PhChatCenteredText,
  ChatCircle as PhChatCircle,
  Chats as PhChats,
  ChatText as PhChatText,
  Check as PhCheck,
  CheckCircle as PhCheckCircle,
  Circle as PhCircle,
  CircleNotch as PhCircleNotch,
  Clipboard as PhClipboard,
  Clock as PhClock,
  Cloud as PhCloud,
  Coins as PhCoins,
  Command as PhCommand,
  Copy as PhCopy,
  Cpu as PhCpu,
  CreditCard as PhCreditCard,
  Cube as PhCube,
  DotsThree as PhDotsThree,
  DotsThreeVertical as PhDotsThreeVertical,
  DownloadSimple as PhDownloadSimple,
  Ear as PhEar,
  EarSlash as PhEarSlash,
  Egg as PhEgg,
  Eject as PhEject,
  Envelope as PhEnvelope,
  Eye as PhEye,
  EyeSlash as PhEyeSlash,
  Files as PhFiles,
  FileText as PhFileText,
  FloppyDisk as PhFloppyDisk,
  FolderOpen as PhFolderOpen,
  GearFine as PhGearFine,
  GearSix as PhGearSix,
  GitBranch as PhGitBranch,
  GitFork as PhGitFork,
  Globe as PhGlobe,
  Graph as PhGraph,
  Hash as PhHash,
  House as PhHouse,
  Image as PhImage,
  Info as PhInfo,
  Key as PhKey,
  Keyboard as PhKeyboard,
  Lightning as PhLightning,
  Link as PhLink,
  List as PhList,
  Lock as PhLock,
  MagnifyingGlass as PhMagnifyingGlass,
  MagnifyingGlassMinus as PhMagnifyingGlassMinus,
  MagnifyingGlassPlus as PhMagnifyingGlassPlus,
  Microphone as PhMicrophone,
  MicrophoneSlash as PhMicrophoneSlash,
  Monitor as PhMonitor,
  MonitorPlay as PhMonitorPlay,
  Moon as PhMoon,
  Network as PhNetwork,
  Notebook as PhNotebook,
  NotePencil as PhNotePencil,
  Package as PhPackage,
  Palette as PhPalette,
  PaperPlaneRight as PhPaperPlaneRight,
  Pause as PhPause,
  PawPrint as PhPawPrint,
  PencilSimple as PhPencilSimple,
  PencilSimpleLine as PhPencilSimpleLine,
  Play as PhPlay,
  Plug as PhPlug,
  PlugsConnected as PhPlugsConnected,
  Plus as PhPlus,
  Power as PhPower,
  Pulse as PhPulse,
  PushPin as PhPushPin,
  PuzzlePiece as PhPuzzlePiece,
  QrCode as PhQrCode,
  Question as PhQuestion,
  Robot as PhRobot,
  Seal as PhSeal,
  ShieldCheck as PhShieldCheck,
  SidebarSimple as PhSidebarSimple,
  SignIn as PhSignIn,
  SlackLogo as PhSlackLogo,
  SlidersHorizontal as PhSlidersHorizontal,
  Smiley as PhSmiley,
  SpeakerHigh as PhSpeakerHigh,
  SpeakerSlash as PhSpeakerSlash,
  Square as PhSquare,
  SquaresFour as PhSquaresFour,
  SquareSplitVertical as PhSquareSplitVertical,
  Stack as PhStack,
  SteeringWheel as PhSteeringWheel,
  Stop as PhStop,
  Sun as PhSun,
  Terminal as PhTerminal,
  TerminalWindow as PhTerminalWindow,
  Trash as PhTrash,
  UploadSimple as PhUploadSimple,
  Users as PhUsers,
  Warning as PhWarning,
  WarningCircle as PhWarningCircle,
  Waveform as PhWaveform,
  Wrench as PhWrench,
  X as PhX
} from '@phosphor-icons/react'
// Phosphor Icons (MIT): one consistent line set app-wide. Names on the left keep the
// call sites unchanged; filled variants pin weight="fill".
import { forwardRef } from 'react'

const filled = (C: Icon) =>
  forwardRef<SVGSVGElement, IconProps>((props, ref) => <C ref={ref} weight="fill" {...props} />) as Icon

export const Activity = PhPulse
export const AlertCircle = PhWarningCircle
export const AlertTriangle = PhWarning
export const AppWindow = PhAppWindow
export const Archive = PhArchive
export const ArchiveOff = PhBoxArrowUp
export const ArrowBarToDown = PhArrowLineDown
export const ArrowBarToUp = PhArrowLineUp
export const ArrowUp = PhArrowUp
export const ArrowUpRight = PhArrowUpRight
export const AtSign = PhAt
export const AudioLines = PhWaveform
export const BarChart3 = PhChartBar
export const Bell = PhBell
export const Book = PhBook
export const Bookmark = PhBookmarkSimple
export const BookmarkFilled = filled(PhBookmarkSimple)
export const Box = PhCube
export const Brain = PhBrain
export const Bug = PhBug
export const Check = PhCheck
export const CheckCircle2 = PhCheckCircle
export const CheckIcon = PhCheck
export const ChevronDown = PhCaretDown
export const ChevronDownIcon = PhCaretDown
export const ChevronLeft = PhCaretLeft
export const ChevronLeftIcon = PhCaretLeft
export const ChevronRight = PhCaretRight
export const ChevronRightIcon = PhCaretRight
export const ChevronUp = PhCaretUp
export const CircleIcon = PhCircle
export const CircleLetterA = PhChatCenteredText
export const Clipboard = PhClipboard
export const Clock = PhClock
export const Cloud = PhCloud
export const Command = PhCommand
export const Copy = PhCopy
export const CopyIcon = PhCopy
export const CornerDownLeft = PhArrowElbowDownLeft
export const Cpu = PhCpu
export const CreditCard = PhCreditCard
export const Download = PhDownloadSimple
export const Ear = PhEar
export const EarOff = PhEarSlash
export const Egg = PhEgg
export const Eject = filled(PhEject)
export const ExternalLink = PhArrowSquareOut
export const Eye = PhEye
export const EyeOff = PhEyeSlash
export const FileImage = PhImage
export const FileText = PhFileText
export const FolderOpen = PhFolderOpen
export const GitBranch = PhGitBranch
export const GitBranchIcon = PhGitBranch
export const GitFork = PhGitFork
export const GitForkIcon = PhGitFork
export const Globe = PhGlobe
export const Hash = PhHash
export const HelpCircle = PhQuestion
export const ImageIcon = PhImage
export const Info = PhInfo
export const Keyboard = PhKeyboard
export const KeyRound = PhKey
export const Layers3 = PhStack
export const LayoutDashboard = PhSquaresFour
export const Link = PhLink
export const Link2 = PhLink
export const LinkIcon = PhLink
export const Loader2 = PhCircleNotch
export const Loader2Icon = PhCircleNotch
export const Lock = PhLock
export const LogIn = PhSignIn
export const Mail = PhEnvelope
export const Maximize = PhArrowsOut
export const MessageCircle = PhChatCircle
export const MessageCode = PhChatText
export const MessageQuestion = PhChatCenteredDots
export const MessageSquareText = PhChatText
export const Mic = PhMicrophone
export const MicOff = PhMicrophoneSlash
export const Monitor = PhMonitor
export const MonitorPlay = PhMonitorPlay
export const Moon = PhMoon
export const MoreHorizontal = PhDotsThree
export const MoreHorizontalIcon = PhDotsThree
export const MoreVertical = PhDotsThreeVertical
export const Network = PhNetwork
export const NotebookTabs = PhNotebook
export const Package = PhPackage
export const Palette = PhPalette
export const PanelBottom = PhSquareSplitVertical
export const PanelLeftIcon = PhSidebarSimple
export const PanelTop = PhBrowser
export const Pause = PhPause
export const PawPrint = PhPawPrint
export const Pencil = PhPencilSimple
export const PencilIcon = PhPencilSimple
export const PencilLine = PhPencilSimpleLine
export const Pin = PhPushPin
export const Play = PhPlay
export const Plug = PhPlug
export const Plus = PhPlus
export const Power = PhPower
export const QrCode = PhQrCode
export const RefreshCw = PhArrowClockwise
export const RefreshCwIcon = PhArrowClockwise
export const Save = PhFloppyDisk
export const Search = PhMagnifyingGlass
export const SearchIcon = PhMagnifyingGlass
export const Send = PhPaperPlaneRight
export const Settings = PhGearSix
export const Settings2 = PhGearFine
export const ShieldLock = PhShieldCheck
export const SlidersHorizontal = PhSlidersHorizontal
export const SmilePlusIcon = PhSmiley
export const Square = PhSquare
export const Starmap = PhGraph
export const SteeringWheel = PhSteeringWheel
export const StopFilled = filled(PhStop)
export const Sun = PhSun
export const Terminal = PhTerminalWindow
export const Trash2 = PhTrash
export const Upload = PhUploadSimple
export const Users = PhUsers
export const Volume2 = PhSpeakerHigh
export const Volume2Icon = PhSpeakerHigh
export const VolumeX = PhSpeakerSlash
export const VolumeXIcon = PhSpeakerSlash
export const Wrench = PhWrench
export const X = PhX
export const XIcon = PhX
export const Zap = PhLightning
export const ZapFilled = filled(PhLightning)
export const ZoomIn = PhMagnifyingGlassPlus
export const ZoomOut = PhMagnifyingGlassMinus
export const Books = PhBooks
export const Chats = PhChats
export const Coins = PhCoins
export const Files = PhFiles
export const House = PhHouse
export const List = PhList
export const NotePencil = PhNotePencil
export const PlugsConnected = PhPlugsConnected
export const PuzzlePiece = PhPuzzlePiece
export const Robot = PhRobot
export const Seal = PhSeal
export const SlackLogo = PhSlackLogo
export const TerminalIcon = PhTerminal

export type { Icon as IconComponent } from '@phosphor-icons/react'

/**
 * Named icon-size scale — the single source of truth for SVG icon dimensions,
 * replacing ad-hoc `h-N w-N` / `size={N}`. Use `<Icon className={iconSize.sm} />`
 * (Tailwind `size-*` sets w+h and beats the icon's default 24px); compose with
 * `cn()` for colour/animation classes.
 */
export const iconSize = {
  xs: 'size-3', // 12px
  sm: 'size-3.5', // 14px
  md: 'size-4', // 16px
  lg: 'size-5', // 20px
  xl: 'size-6' // 24px
} as const

export type IconSize = keyof typeof iconSize
