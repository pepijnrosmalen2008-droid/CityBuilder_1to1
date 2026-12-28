import { M } from './modellen';
import { stadspoort } from './modellen2';

// Latere modellen staan achteraan, zodat het zaad (en dus de vorm) van alle eerdere gelijk blijft.
M('stadspoortopen', stadspoort(true), { bereik: 6 });
