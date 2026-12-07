import '../../css/util/archetype-chip.css'

import { FC } from 'react'
import { Link } from 'react-router-dom'
import { Chip } from '@mui/material'
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded'

// an archetype as a chip linking to its page - the chevron tells it apart from the plain tags beside it (phones have no hover).
// names are case-sensitive, so pass them exactly as the suggestions give them
const ArchetypeChip: FC<{ archetype: string }> = ({ archetype }) => (
	<Chip
		className='archetype-chip'
		component={Link}
		to={`/archetype/${encodeURIComponent(archetype)}`}
		clickable
		label={
			<>
				{archetype}
				<ChevronRightRoundedIcon />
			</>
		}
	/>
)

export default ArchetypeChip
