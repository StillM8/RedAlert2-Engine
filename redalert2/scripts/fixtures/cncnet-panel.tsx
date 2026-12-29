import React from 'react';
import { createRoot } from 'react-dom/client';
import { CnCNet } from '../../src/gui/screen/mainMenu/cncnet/component/CnCNet';
createRoot(document.getElementById('panel')!).render(<CnCNet />);
