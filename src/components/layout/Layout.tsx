import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import CloseIcon from '@mui/icons-material/Close'
import GraphicEqIcon from '@mui/icons-material/GraphicEq'
import InventoryIcon from '@mui/icons-material/Inventory2'
import MenuIcon from '@mui/icons-material/Menu'
import {
  AppBar,
  Badge,
  Box,
  Button,
  Container,
  Dialog,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Stack,
  type Theme,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from '@mui/material'
import { MouseEvent, ReactNode, useState } from 'react'
import { Link as RouterLink, useLocation } from 'react-router-dom'

import TroveImportDialog from '@/components/shared/TroveImportDialog'
import { PUZZLE_NAV_ITEMS } from '@/config/puzzles'
import { useTrove } from '@/contexts/useTrove'

interface LayoutProps {
  children: ReactNode
}

interface NavItem {
  label: string
  path: string
}

interface NavGroup {
  label: string
  items: NavItem[]
  preserveLabel?: boolean
}

type NavEntry = NavItem | NavGroup

function isNavGroup(entry: NavEntry): entry is NavGroup {
  return 'items' in entry
}

export default function Layout({ children }: LayoutProps) {
  const location = useLocation()
  const { inventoryMap } = useTrove()
  const isDesktop = useMediaQuery((theme: Theme) => theme.breakpoints.up('lg'))
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null)
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [troveDialogOpen, setTroveDialogOpen] = useState(false)
  const [jewelsDialogOpen, setJewelsDialogOpen] = useState(false)

  const navEntries: NavEntry[] = [
    { label: 'Raids', path: '/' },
    { label: 'Adventure Log', path: '/adventure-log' },
    {
      label: 'Puzzle Solvers',
      preserveLabel: true,
      items: PUZZLE_NAV_ITEMS.map(({ label, path }) => ({ label, path })),
    },
    {
      label: 'Gear',
      items: [
        { label: 'Gear Wiki', path: '/gear/wiki' },
        { label: 'Gear Planner', path: '/gear/planner' },
      ],
    },
    {
      label: 'Crafting',
      items: [
        { label: 'Viktranium Experiment', path: '/crafting/viktranium' },
        { label: 'Green Steel', path: '/crafting/greensteel' },
        { label: 'Legendary Green Steel', path: '/crafting/lgs' },
      ],
    },
    { label: 'Trove Explorer', path: '/trove/explorer' },
    { label: 'TR Planner', path: '/tools/tr-planner' },
  ]

  const converterNav = {
    label: 'DP/Shard Converter',
    path: '/tools/converter',
    tooltip: 'Estimate DDO Point, Astral Shard, and HKD values using store bundle ranges.',
  }

  const handleMenuOpen = (event: MouseEvent<HTMLElement>, label: string) => {
    setAnchorEl(event.currentTarget)
    setOpenMenu(label)
  }

  const handleMenuClose = () => {
    setAnchorEl(null)
    setOpenMenu(null)
  }

  const isGroupActive = (group: NavGroup) => {
    return group.items.some((item) => location.pathname === item.path)
  }

  const getActiveGroupLabel = (group: NavGroup) => {
    if (group.preserveLabel) {
      return group.label
    }

    const active = group.items.find((item) => location.pathname === item.path)
    return active ? active.label : group.label
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="sticky" color="default" elevation={1}>
        <Container maxWidth={false}>
          <Toolbar disableGutters sx={{ minHeight: { xs: 56, md: 60 }, py: 0.5, gap: 1 }}>
            <IconButton
              color="inherit"
              edge="start"
              aria-label="Open navigation menu"
              aria-expanded={mobileDrawerOpen && !isDesktop}
              aria-controls="mobile-nav-drawer"
              onClick={() => setMobileDrawerOpen(true)}
              sx={{ display: { xs: 'inline-flex', lg: 'none' }, flexShrink: 0 }}
            >
              <MenuIcon />
            </IconButton>

            <Typography
              variant="h6"
              noWrap
              component={RouterLink}
              to="/"
              sx={{
                mr: { xs: 1, lg: 3 },
                display: 'flex',
                alignItems: 'center',
                flexShrink: 0,
                fontFamily: 'monospace',
                fontWeight: 700,
                fontSize: { xs: '1.05rem', sm: '1.2rem' },
                letterSpacing: { xs: '.16rem', sm: '.26rem' },
                color: 'inherit',
                textDecoration: 'none',
              }}
            >
              DDO AUDIT
            </Typography>

            <Stack
              component="nav"
              aria-label="Main navigation"
              direction="row"
              useFlexGap
              flexWrap="wrap"
              alignItems="center"
              spacing={0.5}
              sx={{ flexGrow: 1, minWidth: 0, display: { xs: 'none', lg: 'flex' } }}
            >
              {navEntries.map((entry) => {
                if (isNavGroup(entry)) {
                  const isActive = isGroupActive(entry)
                  return (
                    <Box key={entry.label} sx={{ display: 'flex', alignItems: 'center' }}>
                      <Button
                        size="small"
                        onClick={(e) => handleMenuOpen(e, entry.label)}
                        variant={isActive ? 'contained' : 'text'}
                        color={isActive ? 'primary' : 'inherit'}
                        endIcon={<ArrowDropDownIcon />}
                        aria-haspopup="true"
                        aria-expanded={openMenu === entry.label}
                        sx={{
                          px: 1.25,
                          py: 0.75,
                          whiteSpace: 'nowrap',
                          textTransform: 'none',
                          fontWeight: 600,
                        }}
                      >
                        {getActiveGroupLabel(entry)}
                      </Button>
                      <Menu
                        anchorEl={anchorEl}
                        open={openMenu === entry.label}
                        onClose={handleMenuClose}
                        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
                      >
                        {entry.items.map((item) => {
                          const isItemActive = location.pathname === item.path
                          return (
                            <MenuItem
                              key={item.path}
                              component={RouterLink}
                              to={item.path}
                              onClick={handleMenuClose}
                              selected={isItemActive}
                              aria-current={isItemActive ? 'page' : undefined}
                            >
                              {item.label}
                            </MenuItem>
                          )
                        })}
                        {entry.label === 'Gear' && [
                          <Divider key="gear-divider" />,
                          <MenuItem
                            key="sentient-jewel-voices"
                            onClick={() => {
                              handleMenuClose()
                              setJewelsDialogOpen(true)
                            }}
                          >
                            <ListItemIcon>
                              <GraphicEqIcon fontSize="small" />
                            </ListItemIcon>
                            Sentient Jewel Voices
                          </MenuItem>,
                        ]}
                      </Menu>
                    </Box>
                  )
                }

                const isActive = location.pathname === entry.path
                return (
                  <Button
                    key={entry.path}
                    size="small"
                    component={RouterLink}
                    to={entry.path}
                    variant={isActive ? 'contained' : 'text'}
                    color={isActive ? 'primary' : 'inherit'}
                    aria-current={isActive ? 'page' : undefined}
                    sx={{
                      px: 1.15,
                      py: 0.75,
                      whiteSpace: 'nowrap',
                      textTransform: 'none',
                      fontWeight: 600,
                    }}
                  >
                    {entry.label}
                  </Button>
                )
              })}
            </Stack>

            <Stack direction="row" alignItems="center" spacing={1} sx={{ flexShrink: 0, ml: 'auto' }}>
              <Tooltip title={converterNav.tooltip}>
                <Button
                  size="small"
                  component={RouterLink}
                  to={converterNav.path}
                  variant={location.pathname === converterNav.path ? 'contained' : 'text'}
                  color={location.pathname === converterNav.path ? 'primary' : 'inherit'}
                  aria-current={location.pathname === converterNav.path ? 'page' : undefined}
                  sx={{
                    display: { xs: 'none', lg: 'inline-flex' },
                    px: 1.15,
                    py: 0.75,
                    whiteSpace: 'nowrap',
                    textTransform: 'none',
                    fontWeight: 600,
                  }}
                >
                  {converterNav.label}
                </Button>
              </Tooltip>

              {/* Trove Import Button — right side of toolbar */}
              <Badge
                badgeContent={inventoryMap.size > 0 ? '✓' : undefined}
                color="success"
                sx={{ '& .MuiBadge-badge': { top: 4, right: 4 } }}
              >
                <Tooltip title="Import inventory data from DDO Helper Trove plugin">
                  <Button
                    onClick={() => setTroveDialogOpen(true)}
                    color="inherit"
                    variant="outlined"
                    size="small"
                    startIcon={<InventoryIcon />}
                    sx={{
                      whiteSpace: 'nowrap',
                      textTransform: 'none',
                      borderColor: 'rgba(255, 255, 255, 0.22)',
                      px: 1.25,
                    }}
                  >
                    Trove
                  </Button>
                </Tooltip>
              </Badge>
            </Stack>
          </Toolbar>
        </Container>
      </AppBar>

      {/* Mobile / Vertical Screen Navigation Drawer */}
      <Drawer
        id="mobile-nav-drawer"
        anchor="left"
        open={mobileDrawerOpen && !isDesktop}
        onClose={() => setMobileDrawerOpen(false)}
      >
        <Box sx={{ width: 280, display: 'flex', flexDirection: 'column', height: '100%' }}>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            sx={{ px: 2, py: 1.5 }}
          >
            <Typography
              variant="subtitle1"
              sx={{ fontFamily: 'monospace', fontWeight: 700, letterSpacing: '.18rem' }}
            >
              DDO AUDIT
            </Typography>
            <IconButton
              size="small"
              aria-label="Close navigation menu"
              onClick={() => setMobileDrawerOpen(false)}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </Stack>
          <Divider />
          <List component="nav" aria-label="Mobile navigation" dense sx={{ flexGrow: 1, py: 1 }}>
            {navEntries.map((entry) => {
              if (isNavGroup(entry)) {
                return (
                  <Box key={entry.label}>
                    <ListSubheader
                      disableSticky
                      sx={{
                        bgcolor: 'transparent',
                        lineHeight: '30px',
                        fontWeight: 700,
                        fontSize: '0.72rem',
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        mt: 0.75,
                      }}
                    >
                      {entry.label}
                    </ListSubheader>
                    {entry.items.map((item) => (
                      <ListItemButton
                        key={item.path}
                        component={RouterLink}
                        to={item.path}
                        selected={location.pathname === item.path}
                        aria-current={location.pathname === item.path ? 'page' : undefined}
                        onClick={() => setMobileDrawerOpen(false)}
                        sx={{ pl: 3 }}
                      >
                        <ListItemText primary={item.label} />
                      </ListItemButton>
                    ))}
                    {entry.label === 'Gear' && (
                      <ListItemButton
                        onClick={() => {
                          setMobileDrawerOpen(false)
                          setJewelsDialogOpen(true)
                        }}
                        sx={{ pl: 3 }}
                      >
                        <ListItemIcon sx={{ minWidth: 30 }}>
                          <GraphicEqIcon fontSize="small" />
                        </ListItemIcon>
                        <ListItemText primary="Sentient Jewel Voices" />
                      </ListItemButton>
                    )}
                  </Box>
                )
              }

              return (
                <ListItemButton
                  key={entry.path}
                  component={RouterLink}
                  to={entry.path}
                  selected={location.pathname === entry.path}
                  aria-current={location.pathname === entry.path ? 'page' : undefined}
                  onClick={() => setMobileDrawerOpen(false)}
                >
                  <ListItemText
                    primary={entry.label}
                    slotProps={{ primary: { fontWeight: 600 } }}
                  />
                </ListItemButton>
              )
            })}
            <Divider sx={{ my: 1 }} />
            <ListItemButton
              component={RouterLink}
              to={converterNav.path}
              selected={location.pathname === converterNav.path}
              aria-current={location.pathname === converterNav.path ? 'page' : undefined}
              onClick={() => setMobileDrawerOpen(false)}
            >
              <ListItemText
                primary={converterNav.label}
                slotProps={{ primary: { fontWeight: 600 } }}
              />
            </ListItemButton>
          </List>
        </Box>
      </Drawer>

      <TroveImportDialog
        open={troveDialogOpen}
        onClose={() => setTroveDialogOpen(false)}
      />

      <Dialog
        open={jewelsDialogOpen}
        onClose={() => setJewelsDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          Sentient Jewel Voices
          <IconButton
            aria-label="Close Sentient Jewel Voices dialog"
            onClick={() => setJewelsDialogOpen(false)}
            size="small"
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ p: 0 }}>
          <Box
            component="iframe"
            src="https://s3.amazonaws.com/downloads.dungeonhelper.com/public/voices.html"
            sx={{ width: '100%', height: '70vh', border: 'none' }}
            title="Sentient Jewel Voices"
          />
        </DialogContent>
      </Dialog>

      <Box component="main" sx={{ flexGrow: 1 }}>
        {children}
      </Box>
    </Box>
  )
}
