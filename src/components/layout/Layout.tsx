import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import GraphicEqIcon from '@mui/icons-material/GraphicEq'
import InventoryIcon from '@mui/icons-material/Inventory2'
import { AppBar, Badge, Box, Button, Container, Dialog, DialogContent, DialogTitle, Divider, IconButton, ListItemIcon, Menu, MenuItem, Toolbar, Tooltip, Typography } from '@mui/material'
import { MouseEvent, ReactNode, useState } from 'react'
import { Link as RouterLink, useLocation } from 'react-router-dom'

import { PUZZLE_NAV_ITEMS } from '@/config/puzzles'
import TroveImportDialog from '@/components/shared/TroveImportDialog'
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
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null)
  const [openMenu, setOpenMenu] = useState<string | null>(null)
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
          <Toolbar disableGutters>
            <Typography
              variant="h6"
              noWrap
              component={RouterLink}
              to="/"
              sx={{
                mr: 4,
                display: { xs: 'none', md: 'flex' },
                fontFamily: 'monospace',
                fontWeight: 700,
                letterSpacing: '.3rem',
                color: 'inherit',
                textDecoration: 'none',
              }}
            >
              DDO AUDIT
            </Typography>

            <Box sx={{ flexGrow: 1, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              {navEntries.map((entry) => {
                if (isNavGroup(entry)) {
                  const isActive = isGroupActive(entry)
                  return (
                    <Box key={entry.label}>
                      <Button
                        onClick={(e) => handleMenuOpen(e, entry.label)}
                        variant={isActive ? 'contained' : 'text'}
                        color={isActive ? 'primary' : 'inherit'}
                        endIcon={<ArrowDropDownIcon />}
                        aria-haspopup="true"
                        aria-expanded={openMenu === entry.label}
                        sx={{ my: 1, whiteSpace: 'nowrap' }}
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
                            >
                              {item.label}
                            </MenuItem>
                          )
                        })}
                        {entry.label === 'Gear' && (
                          <Box>
                            <Divider />
                            <MenuItem
                              onClick={() => {
                                handleMenuClose()
                                setJewelsDialogOpen(true)
                              }}
                            >
                              <ListItemIcon>
                                <GraphicEqIcon fontSize="small" />
                              </ListItemIcon>
                              Sentient Jewel Voices
                            </MenuItem>
                          </Box>
                        )}
                      </Menu>
                    </Box>
                  )
                }

                const isActive = location.pathname === entry.path
                return (
                  <Button
                    key={entry.path}
                    component={RouterLink}
                    to={entry.path}
                    variant={isActive ? 'contained' : 'text'}
                    color={isActive ? 'primary' : 'inherit'}
                    sx={{ my: 2, display: 'block' }}
                  >
                    {entry.label}
                  </Button>
                )
              })}
            </Box>

            <Tooltip title={converterNav.tooltip}>
              <Button
                component={RouterLink}
                to={converterNav.path}
                variant={location.pathname === converterNav.path ? 'contained' : 'text'}
                color={location.pathname === converterNav.path ? 'primary' : 'inherit'}
                sx={{ my: 2, mr: 1, textTransform: 'none' }}
              >
                {converterNav.label}
              </Button>
            </Tooltip>

            {/* Trove Import Button — right side of toolbar */}
            <Tooltip title="Import inventory data from DDO Helper Trove plugin">
              <Badge
                badgeContent={inventoryMap.size > 0 ? '✓' : undefined}
                color="success"
                overlap="circular"
              >
                <Button
                  onClick={() => setTroveDialogOpen(true)}
                  color="inherit"
                  size="small"
                  startIcon={<InventoryIcon />}
                  sx={{ ml: 1, textTransform: 'none' }}
                >
                  Trove
                </Button>
              </Badge>
            </Tooltip>
          </Toolbar>
        </Container>
      </AppBar>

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
          <IconButton onClick={() => setJewelsDialogOpen(false)} size="small">
            ✕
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
