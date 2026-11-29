<Qucs Schematic 26.1.1>
<Properties>
  <View=-20,-60,1400,900,1,0,0>
  <Grid=10,10,1>
  <DataSet=notch_encryption.dat>
  <DataDisplay=notch_encryption.dpl>
  <OpenDisplay=0>
  <Script=notch_encryption.m>
  <RunScript=0>
  <showFrame=0>
  <FrameText0=Title>
  <FrameText1=Drawn By:>
  <FrameText2=Date:>
  <FrameText3=Revision:>
</Properties>
<Symbol>
</Symbol>
<Components>
  <Vac Vk 1 100 120 18 -26 0 1 "10 V" 1 "1 kHz" 1 "0" 0 "0" 0 "0" 0 "0" 0>
  <Vac Vm1 1 100 220 18 -26 0 1 "1 V" 1 "200 Hz" 1 "0" 0 "0" 0 "0" 0 "0" 0>
  <Vac Vm2 1 100 320 18 -26 0 1 "1 V" 1 "2 kHz" 1 "0" 0 "0" 0 "0" 0 "0" 0>
  <GND * 1 100 380 0 0 0 0>
  <R R1 1 330 60 -26 15 0 0 "10 Ohm" 1 "26.85" 0 "0.0" 0 "0.0" 0 "26.85" 0 "european" 0>
  <L L1 1 450 110 10 -26 0 1 "10 mH" 1 "" 0>
  <C C1 1 450 200 17 -26 0 1 "2.533 uF" 1 "" 0 "neutral" 0>
  <GND * 1 450 260 0 0 0 0>
  <.TR TR1 1 40 440 0 61 0 0 "lin" 1 "0" 1 "20 ms" 1 "4001" 0 "Trapezoidal" 0 "2" 0 "1 ns" 0 "1e-16" 0 "150" 0 "0.001" 0 "1 pA" 0 "1 uV" 0 "26.85" 0 "1e-3" 0 "1e-6" 0 "1" 0 "CroutLU" 0 "no" 0 "yes" 0 "0" 0>
  <.AC AC1 1 260 440 0 40 0 0 "log" 1 "10 Hz" 1 "100 kHz" 1 "2001" 1 "no" 0>
  <NutmegEq NutmegEq1 1 450 440 -30 18 0 0 "ac" 1 "H_dB=db(v(out)/v(ch))" 1 "H_mag=mag(v(out)/v(ch))" 1>
</Components>
<Wires>
  <100 150 100 190 "msg" 130 160 10 "">
  <100 250 100 290 "" 0 0 0 "">
  <100 350 100 380 "" 0 0 0 "">
  <100 60 100 90 "" 0 0 0 "">
  <100 60 300 60 "ch" 200 30 50 "">
  <360 60 450 60 "out" 420 30 30 "">
  <450 60 450 80 "" 0 0 0 "">
  <450 140 450 170 "" 0 0 0 "">
  <450 230 450 260 "" 0 0 0 "">
</Wires>
<Diagrams>
  <Rect 620 260 640 220 3 #c0c0c0 1 00 1 0 0.002 0.02 1 -12 5 12 1 -1 0.5 1 315 0 225 1 0 0 "Time (s)" "Voltage (V)" "">
	<"ngspice/tran.v(ch)" #ff7f00 0 3 0 0 0>
	<"ngspice/tran.v(msg)" #0000ff 0 3 0 0 0>
  </Rect>
  <Rect 620 560 640 220 3 #c0c0c0 1 00 1 0 0.002 0.02 1 -3 1 3 1 -1 0.5 1 315 0 225 1 0 0 "Time (s)" "Voltage (V)" "">
	<"ngspice/tran.v(out)" #00a000 0 3 0 0 0>
	<"ngspice/tran.v(msg)" #0000ff 1 3 0 0 0>
  </Rect>
  <Rect 620 860 640 220 3 #c0c0c0 1 10 1 10 1 100000 1 -60 10 5 1 -1 0.5 1 315 0 225 1 0 0 "Frequency (Hz)" "|H| (dB)" "">
	<"ngspice/ac.h_db" #800080 0 3 0 0 0>
  </Rect>
</Diagrams>
<Paintings>
  <Text 40 -40 12 #000000 0 "Alice: Vk (key, 1 kHz) + Vm1 + Vm2 (message) in series  ->  channel node 'ch' (Eve probes here)">
  <Text 300 -10 12 #000000 0 "Bob: R1 + series L1-C1 notch at f0 = 1/(2*pi*sqrt(L1*C1)) = 1 kHz  ->  'out'">
</Paintings>
