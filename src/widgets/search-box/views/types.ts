import type { DcrUrlConfig } from "../../../shared/url"
import type {
  DcrSize,
  DcrTarget,
  NavItem,
  SearchBoxState,
} from "../types"

type SizeTokens = Readonly<{
  barClass: string
  inputClass: string
  submitClass: string
  clearClass: string
}>

type ViewCallbacks = Readonly<{
  onInput: (event: Event) => void
  onFocus: () => void
  onKeyDown: (event: KeyboardEvent) => void
  onClear: () => void
  onSubmit: (event: Event) => void
  onItemClick: (item: NavItem) => (event: MouseEvent) => void
  onItemHover: (index: number) => () => void
  onBackdropClick: () => void
}>

type ViewModel = Readonly<{
  state: SearchBoxState
  navItems: ReadonlyArray<NavItem>
  placeholder: string
  urlConfig: DcrUrlConfig
  minChars: number
  size: DcrSize
  target: DcrTarget
  showHero: boolean
  backdrop: boolean
  callbacks: ViewCallbacks
}>

type SearchBoxViewReady = Readonly<{
  model: ViewModel
  tokens: SizeTokens
  dropdownOpen: boolean
  hasInput: boolean
  isLoading: boolean
  activeDescendant: string | undefined
}>

export type { SearchBoxViewReady, SizeTokens, ViewCallbacks, ViewModel }
