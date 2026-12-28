# Takes the drums out of each recording: <tune>.wav to <tune>-drums.wav, 20 s at a time. (pip install demucs)
#   python3 split.py <folder> <threads> <tune...>
import sys, torch, numpy as np, soundfile as sf, time, os; os.chdir(sys.argv[1])
from demucs.pretrained import get_model
from demucs.apply import apply_model
torch.set_num_threads(int(sys.argv[2])); torch.set_flush_denormal(True); m=get_model('htdemucs'); m.eval(); N=m.sources
for n in sys.argv[3:]:
    y,sr=sf.read(n+'.wav',dtype='float32'); r=y.mean(1); mu,sd=r.mean(),r.std(); out=np.zeros((4,)+y.shape,np.float32); w=np.zeros(len(y),np.float32); C,X=22*sr,2*sr; t0=time.time()
    for a in range(0,len(y),C-X):
        b=min(len(y),a+C)
        if b-a<X and a: break
        with torch.inference_mode(): s=apply_model(m,torch.tensor(((y[a:b]-mu)/sd).T.copy())[None],split=True,overlap=.25,shifts=0)[0].numpy()*sd
        g=np.ones(b-a,np.float32); k=min(X,b-a)
        if a: g[:k]=np.linspace(1e-3,1,k)
        if b<len(y): g[-k:]=np.minimum(g[-k:],np.linspace(1,1e-3,k))
        out[:,a:b]+=s.transpose(0,2,1)*g[:,None]; w[a:b]+=g; print(n,round(a/sr),'s done in %.0f'%(time.time()-t0),flush=True)
    out/=np.maximum(w,1e-6)[None,:,None]; d=out[N.index('drums')]
    sf.write(n+'-drums.wav',d,sr,subtype='FLOAT'); print(n,'share',{k:round(float((out[i]**2).sum()/(y**2).sum()),2) for i,k in enumerate(N)},flush=True)
