import { Component, ChangeDetectorRef, inject, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core'
import { KeysService } from '../Services/keys.service'
import { SnackBarHelperService } from '../Services/snack-bar-helper.service'
import { web3WalletABI } from '../../assets/public/ContractABIs'
import { ethers } from 'ethers'
import { getInjectedWallet, createWalletProvider, connectWallet } from '../shared/injected-wallet'
import { MatIconModule } from '@angular/material/icon'
import { FormsModule } from '@angular/forms'
import { MatInputModule } from '@angular/material/input'
import { MatFormFieldModule, MatLabel } from '@angular/material/form-field'
import { TranslateModule } from '@ngx-translate/core'

import { MatButtonModule } from '@angular/material/button'
import { MatCardModule } from '@angular/material/card'
const BankAddress = '0x413744D59d31AFDC2889aeE602636177805Bd7b0'

@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
  selector: 'app-wallet-web3',
  templateUrl: './wallet-web3.component.html',
  styleUrls: ['./wallet-web3.component.scss'],
  imports: [MatCardModule, MatButtonModule, TranslateModule, MatFormFieldModule, MatLabel, MatInputModule, FormsModule, MatIconModule]
})
export class WalletWeb3Component implements OnInit, OnDestroy {
  private readonly keysService = inject(KeysService)
  private readonly snackBarHelperService = inject(SnackBarHelperService)
  private readonly changeDetectorRef = inject(ChangeDetectorRef)


  userData: object
  session = false
  walletBalance = '0'
  myBEEBalance = 0
  inputAmount: number = null
  successResponse = false
  mintButtonDisabled = true
  challengeSolved = false
  errorMessage = ''
  metamaskAddress = ''
  private readonly injectedWallet = getInjectedWallet()
  private readonly chainChanged = () => { void this.handleChainChanged() }

  ngOnInit (): void {
    this.handleAuth()
    this.injectedWallet?.on?.('chainChanged', this.chainChanged)
  }

  ngOnDestroy (): void {
    this.injectedWallet?.removeListener?.('chainChanged', this.chainChanged)
  }

  async handleChainChanged () {
    await this.handleAuth()
  }

  async depositETH () {
    try {
      const provider = createWalletProvider()
      const signer = await provider.getSigner()

      const contract = new ethers.Contract(BankAddress, web3WalletABI, signer)
      const depositAmount = this.inputAmount.toString()
      const transaction = await contract.ethdeposit(this.metamaskAddress, {
        value: ethers.parseEther(depositAmount)
      })
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const txConfirmation = await transaction.wait()
      this.getUserEthBalance()
    } catch (error) {
      this.errorMessage = error.message
    }
  }

  async withdrawETH () {
    try {
      const provider = createWalletProvider()
      const signer = await provider.getSigner()

      const contract = new ethers.Contract(BankAddress, web3WalletABI, signer)
      const withdrawalAmount = this.inputAmount.toString()
      const transaction = await contract.withdraw(
        ethers.parseEther(withdrawalAmount)
      )
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const txConfirmation = await transaction.wait()
      this.getUserEthBalance()
    } catch (error) {
      this.errorMessage = error.message
    }
  }

  async getUserEthBalance () {
    try {
      const provider = createWalletProvider()
      const signer = await provider.getSigner()
      const contract = new ethers.Contract(BankAddress, web3WalletABI, signer)
      const userBalance = await contract.balanceOf(this.metamaskAddress)
      const formattedBalance = ethers.formatEther(userBalance)
      this.walletBalance = formattedBalance
    } catch (error) {
      this.errorMessage = error.message
    }
  }

  async handleAuth () {
    try {
      const ethereum = this.injectedWallet
      if (!ethereum) {
        this.snackBarHelperService.open('PLEASE_INSTALL_WEB3_WALLET', 'errorBar')
        return
      }

      const wallet = await connectWallet(ethereum)
      this.metamaskAddress = wallet.account
      this.keysService.walletAddressSend(this.metamaskAddress).subscribe(
        {
          next: (response) => {
            if (response.success) {
              this.successResponse = response.status
              this.mintButtonDisabled = true
            }
          },
          error: (error) => {
            console.error(error)
          }
        }
      )
      this.userData = {
        address: wallet.account,
        chain: wallet.chainId,
        network: 'evm'
      }
      await ethereum.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: '0xaa36a7',
            chainName: 'Sepolia Test Network',
            nativeCurrency: {
              name: 'SepoliaETH',
              symbol: 'ETH',
              decimals: 18
            },
            rpcUrls: ['https://ethereum-sepolia.blockpi.network/v1/rpc/public'],
            blockExplorerUrls: ['https://sepolia.etherscan.io/']
          }
        ]
      })
      const targetChainId = '11155111'
      const currentChainId = wallet.chainId.toString()

      if (currentChainId !== targetChainId) {
        this.session = false
        this.snackBarHelperService.open('PLEASE_CONNECT_TO_SEPOLIA_NETWORK', 'errorBar')
      } else {
        this.session = true
        this.getUserEthBalance()
      }
      this.changeDetectorRef.detectChanges()
    } catch (err) {
      console.log(err)
    }
  }
}
