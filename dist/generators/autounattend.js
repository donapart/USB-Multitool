"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AutounattendGenerator = void 0;
const vscode = require("vscode");
const fs = require("fs");
class AutounattendGenerator {
    async generate(destPath) {
        // Wizard
        const computerName = await vscode.window.showInputBox({
            prompt: 'Computer Name',
            placeHolder: 'WIN-PC',
            value: 'WIN-PC'
        });
        if (!computerName)
            return;
        const username = await vscode.window.showInputBox({
            prompt: 'Admin Username',
            placeHolder: 'Admin',
            value: 'Admin'
        });
        if (!username)
            return;
        const password = await vscode.window.showInputBox({
            prompt: 'Admin Password',
            password: true
        });
        if (!password)
            return;
        const locale = await vscode.window.showQuickPick([
            { label: 'de-DE', description: 'German (Germany)' },
            { label: 'en-US', description: 'English (United States)' },
            { label: 'en-GB', description: 'English (United Kingdom)' },
            { label: 'fr-FR', description: 'French (France)' }
        ], { placeHolder: 'Select Locale' });
        if (!locale)
            return;
        const skipOobe = await vscode.window.showQuickPick([
            { label: 'Yes', value: true },
            { label: 'No', value: false }
        ], { placeHolder: 'Skip OOBE (Out-of-Box Experience)?' });
        // Generate XML
        const xml = `<?xml version="1.0" encoding="utf-8"?>
<unattend xmlns="urn:schemas-microsoft-com:unattend">
    <settings pass="windowsPE">
        <component name="Microsoft-Windows-International-Core-WinPE" processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS" xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
            <SetupUILanguage>
                <UILanguage>${locale.label}</UILanguage>
            </SetupUILanguage>
            <InputLocale>${locale.label}</InputLocale>
            <SystemLocale>${locale.label}</SystemLocale>
            <UILanguage>${locale.label}</UILanguage>
            <UserLocale>${locale.label}</UserLocale>
        </component>
        <component name="Microsoft-Windows-Setup" processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS" xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
            <UserData>
                <AcceptEula>true</AcceptEula>
                <FullName>${username}</FullName>
                <Organization></Organization>
            </UserData>
        </component>
    </settings>
    <settings pass="specialize">
        <component name="Microsoft-Windows-Shell-Setup" processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS" xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
            <ComputerName>${computerName}</ComputerName>
            <TimeZone>W. Europe Standard Time</TimeZone>
        </component>
    </settings>
    <settings pass="oobeSystem">
        <component name="Microsoft-Windows-Shell-Setup" processorArchitecture="amd64" publicKeyToken="31bf3856ad364e35" language="neutral" versionScope="nonSxS" xmlns:wcm="http://schemas.microsoft.com/WMIConfig/2002/State" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
            <OOBE>
                <HideEULAPage>true</HideEULAPage>
                <HideLocalAccountScreen>true</HideLocalAccountScreen>
                <HideOEMRegistrationScreen>true</HideOEMRegistrationScreen>
                <HideOnlineAccountScreens>true</HideOnlineAccountScreens>
                <HideWirelessSetupInOOBE>true</HideWirelessSetupInOOBE>
                <ProtectYourPC>3</ProtectYourPC>
                <SkipMachineOOBE>${skipOobe?.value ? 'true' : 'false'}</SkipMachineOOBE>
                <SkipUserOOBE>${skipOobe?.value ? 'true' : 'false'}</SkipUserOOBE>
            </OOBE>
            <UserAccounts>
                <LocalAccounts>
                    <LocalAccount wcm:action="add">
                        <Name>${username}</Name>
                        <Group>Administrators</Group>
                        <Password>
                            <Value>${password}</Value>
                            <PlainText>true</PlainText>
                        </Password>
                    </LocalAccount>
                </LocalAccounts>
            </UserAccounts>
            <AutoLogon>
                <Enabled>true</Enabled>
                <Username>${username}</Username>
                <Password>
                    <Value>${password}</Value>
                    <PlainText>true</PlainText>
                </Password>
                <LogonCount>1</LogonCount>
            </AutoLogon>
        </component>
    </settings>
</unattend>`;
        fs.writeFileSync(destPath, xml, 'utf8');
    }
}
exports.AutounattendGenerator = AutounattendGenerator;
//# sourceMappingURL=autounattend.js.map