import React from 'react';

// Web and older iOS keep their existing dock.
export default function TabShell({renderContent,dock}){
 return <>{renderContent()}{dock}</>;
}
